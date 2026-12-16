import { lockProductionOrder } from '../utils/internalOrderState';
import { validateBatch, BusinessError } from '../utils/checkoutRules';
import { Response } from 'express';
import { query, getConnection } from '../../db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import { expandRecipeToIngredients } from '../services/recipeComposition.service';
import { calculateCost } from '../utils/unitConverter.js';

import { getSubscriptionState, FREE_LIMITS } from '../utils/subscription.js';

export const getBatches = async (req: AuthRequest, res: Response): Promise<void> => {
    const { start, end } = req.query;
    try {
        let sql = `
            SELECT pb.*, r.name as recipe_name
            FROM production_batches pb
            LEFT JOIN recipes r ON pb.recipe_id = r.id
            WHERE pb.user_id = ?
        `;
        const params: any[] = [req.user.id];

        if (start && end) {
            sql += ' AND pb.production_date BETWEEN ? AND ?';
            params.push(start, end);
        }

        sql += ' ORDER BY pb.production_date DESC, pb.created_at DESC';

        const batches = await query(sql, params);
        res.json(batches);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch production batches' });
    }
};

export const createBatch = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!validateBatch(req.body, false)) { res.status(400).json({ error: 'Dados de produção inválidos.' }); return; }
    const { recipe_id, quantity, unit, production_date, expiry_date, notes, order_id } = req.body;

    const conn = await getConnection();
let transactionActive = false;
    const txQuery = async (sql: string, params: any[]) => (await conn.query(sql, params))[0];
    try {
        await conn.beginTransaction();
        transactionActive = true;
        // Verificar Limite para usuários Free
        const userRows = await txQuery('SELECT is_pro, pro_expires_at FROM users WHERE id = ?', [req.user.id]) as any[];
        const subscription = getSubscriptionState(userRows[0]);

        if (!subscription.isActive) {
            const countRows = await txQuery('SELECT COUNT(*) as count FROM production_batches WHERE user_id = ?', [req.user.id]) as any[];
            if (countRows[0].count >= FREE_LIMITS.production) {
                res.status(403).json({
                    code: 'PLAN_LIMIT_REACHED',
                    error: 'Limite atingido',
                    details: `Você atingiu o limite de ${FREE_LIMITS.production} lotes de produção do plano gratuito. Faça o upgrade para o Plano Pro para controle de produção ilimitado!`
                });
                if (transactionActive) { transactionActive = false; await conn.rollback(); }
                return;
            }
        }

        const formatDate = (dateStr: string) => {
            if (!dateStr) return null;
            return dateStr.split('T')[0];
        };

        const prodDate = formatDate(production_date);
        const expDate = expiry_date ? formatDate(expiry_date) : null;
        const orderId = order_id ? Number(order_id) : null;

        // SEC-005 Validation
        const [recipeCheck] = await txQuery('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [recipe_id, req.user.id]) as any[];
        if (!recipeCheck || recipeCheck.length === 0) {
            res.status(403).json({ error: 'Receita inválida ou não pertence a você' });
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            return;
        }

        if (orderId) {
            await lockProductionOrder(conn, orderId, req.user.id);

            const orderItems = await txQuery('SELECT SUM(quantity) AS quantity FROM order_items WHERE order_id = ? AND recipe_id = ? GROUP BY recipe_id', [orderId, recipe_id]) as any[];
            if (!orderItems || orderItems.length === 0) {
                res.status(400).json({ error: 'Receita não consta neste pedido' });
                if (transactionActive) { transactionActive = false; await conn.rollback(); }
                return;
            }

            const requestedQuantity = Number(orderItems[0].quantity);

            const existingBatches = await txQuery(`
                SELECT SUM(quantity) as total_produced 
                FROM production_batches 
                WHERE order_id = ? AND recipe_id = ? AND status != 'cancelado'
            `, [orderId, recipe_id]) as any[];

            const producedQuantity = Number(existingBatches[0].total_produced) || 0;
            if (Number(quantity) + producedQuantity > requestedQuantity) {
                res.status(400).json({ error: `Quantidade de lotes supera o pedido. Faltam: ${Math.max(0, requestedQuantity - producedQuantity)}` });
                if (transactionActive) { transactionActive = false; await conn.rollback(); }
                return;
            }
        }

        const result = await txQuery(`
      INSERT INTO production_batches 
      (user_id, order_id, recipe_id, quantity, unit, production_date, expiry_date, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'planejado', ?)
    `, [req.user.id, orderId, recipe_id, quantity, unit, prodDate, expDate, notes || null]) as ResultSetHeader;

        await conn.commit();
        transactionActive = false;
        res.json({ id: result.insertId, success: true });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(err instanceof BusinessError ? err.status : 500).json({ error: err instanceof BusinessError ? err.message : 'Failed to create production batch' });
    } finally { try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); } }
};

export const updateBatch = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!validateBatch(req.body, true)) { res.status(400).json({ error: 'Dados de produção inválidos.' }); return; }
    const { id } = req.params;
    const { recipe_id, quantity, unit, production_date, expiry_date, status, notes, order_id } = req.body;
    const hasOrderIdInBody = Object.prototype.hasOwnProperty.call(req.body, 'order_id');

    const conn = await getConnection();
    let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        // Order antes do lote: mesma ordem de locks da conclusão direta.
        const [snapshot] = await conn.execute<RowDataPacket[]>('SELECT order_id FROM production_batches WHERE id = ? AND user_id = ?', [id, req.user.id]);
        if (!snapshot.length) throw new BusinessError('Lote não encontrado.', 404);
        const previousOrderId = snapshot[0].order_id == null ? null : Number(snapshot[0].order_id);
        const orderId = hasOrderIdInBody ? (order_id ? Number(order_id) : null) : previousOrderId;
        const orderIds = [...new Set([previousOrderId, orderId].filter((v): v is number => v != null))].sort((a, b) => a - b);
        for (const linkedId of orderIds) await lockProductionOrder(conn, linkedId, req.user.id);

        const [currentBatch] = await conn.execute(
            'SELECT status, order_id FROM production_batches WHERE id = ? AND user_id = ? FOR UPDATE',
            [id, req.user.id]
        ) as any;

        if (!currentBatch || currentBatch.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(404).json({ error: 'Lote não encontrado' });
            return;
        }

        if ((currentBatch[0].order_id == null ? null : Number(currentBatch[0].order_id)) !== previousOrderId) throw new BusinessError('Vínculo do lote mudou. Recarregue e tente novamente.', 409);
        const oldStatus = currentBatch[0].status;
        if (oldStatus === 'cancelado') throw new BusinessError('Lote cancelado não pode ser reaberto. Crie um novo lote.', 409);

        // Se já estava concluído, bloquear edição
        if (oldStatus === 'concluido') {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(403).json({ error: 'Lotes já concluídos não podem ser editados. Crie um novo lote.' });
            return;
        }

        const formatDate = (dateStr: string) => {
            if (!dateStr) return null;
            return dateStr.split('T')[0];
        };

        const prodDate = formatDate(production_date);
        const expDate = expiry_date ? formatDate(expiry_date) : null;

        // SEC-005 Validation
        const [recipeCheck] = await conn.execute('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [recipe_id, req.user.id]) as any[];
        if (!recipeCheck || recipeCheck.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(403).json({ error: 'Receita inválida ou não pertence a você' });
            return;
        }

        if (orderId) {
            const [orderItems] = await conn.execute('SELECT SUM(quantity) AS quantity FROM order_items WHERE order_id = ? AND recipe_id = ? GROUP BY recipe_id', [orderId, recipe_id]) as any[];
            if (!orderItems || orderItems.length === 0) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }
                res.status(400).json({ error: 'Receita não consta neste pedido' });
                return;
            }

            const requestedQuantity = Number(orderItems[0].quantity);

            const [existingBatches] = await conn.execute(`
                SELECT SUM(quantity) as total_produced 
                FROM production_batches 
                WHERE order_id = ? AND recipe_id = ? AND id != ? AND status != 'cancelado'
            `, [orderId, recipe_id, id]) as any[];

            const producedQuantity = Number(existingBatches[0].total_produced) || 0;
            if (Number(quantity) + producedQuantity > requestedQuantity) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }
                res.status(400).json({ error: `Quantidade de lotes supera o pedido. Faltam: ${Math.max(0, requestedQuantity - producedQuantity)}` });
                return;
            }
        }

        if (oldStatus !== 'em_producao' && status === 'em_producao') {
            await conn.execute(`
        UPDATE production_batches 
        SET recipe_id = ?, order_id = ?, quantity = ?, unit = ?, production_date = ?, 
            expiry_date = ?, status = ?, notes = ?, started_at = NOW()
        WHERE id = ? AND user_id = ?
      `, [recipe_id, orderId, quantity, unit, prodDate, expDate, status, notes || null, id, req.user.id]);
        } else {
            await conn.execute(`
        UPDATE production_batches 
        SET recipe_id = ?, order_id = ?, quantity = ?, unit = ?, production_date = ?, 
            expiry_date = ?, status = ?, notes = ?
        WHERE id = ? AND user_id = ?
      `, [recipe_id, orderId, quantity, unit, prodDate, expDate, status, notes || null, id, req.user.id]);
        }

        if (oldStatus !== 'concluido' && status === 'concluido') {
            const [recipeData] = await conn.execute(`
        SELECT r.*, r.name as recipe_name
        FROM recipes r
        WHERE r.id = ? AND r.user_id = ?
      `, [recipe_id, req.user.id]) as any;

            if (!recipeData || recipeData.length === 0) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }
                    res.status(404).json({ error: 'Receita não encontrada' });
                return;
            }

            const recipe = recipeData[0];
            const composition = await expandRecipeToIngredients(conn, recipe_id, req.user.id, parseFloat(quantity));

            let baseIngredientsCost = 0;

            for (const ing of composition.ingredients) {
                // expandRecipeToIngredients já normalizou a quantity para a unidade do estoque (ing.unit)
                const consumedQuantity = ing.quantity;

                // Custo = quantidade total na unidade base * preço unitário
                const cost = ing.quantity * ing.price_unit;
                baseIngredientsCost += cost;

                await conn.execute(`
          INSERT INTO stock_movements (user_id, batch_id, ingredient_id, type, quantity, notes)
          VALUES (?, ?, ?, 'OUT', ?, ?)
        `, [
                    req.user.id,
                    id,
                    ing.ingredient_id,
                    consumedQuantity,
                    `Produção: ${recipe.recipe_name} (Lote #${id})`
                ]);

                await conn.execute(`
          UPDATE ingredients 
          SET stock_quantity = stock_quantity - ? 
          WHERE id = ? AND user_id = ?
        `, [consumedQuantity, ing.ingredient_id, req.user.id]);



            }

            const totalRecipeCost = baseIngredientsCost + composition.labor_cost + composition.overhead_cost;

            const totalProductionCost = (totalRecipeCost || 0);

            if (totalProductionCost > 0) {
                await conn.execute(`
          INSERT INTO transactions (user_id, batch_id, type, amount, description, transaction_date, notes)
          VALUES (?, ?, 'despesa', ?, ?, ?, ?)
        `, [
                    req.user.id,
                    id,
                    totalProductionCost.toFixed(2),
                    `Custo de Produção: ${recipe.recipe_name}`,
                    prodDate,
                    `Lote #${id} - ${quantity} ${unit}`
                ]);
            }
        }

        await conn.commit();
        transactionActive = false;
        res.json({ success: true });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('Erro ao atualizar produção:', err);
        res.status(err instanceof BusinessError ? err.status : 500).json({ error: err instanceof BusinessError ? err.message : 'Failed to update production batch' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const deleteBatch = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
        const [currentBatch] = await query('SELECT status FROM production_batches WHERE id = ? AND user_id = ?', [id, req.user.id]) as any[];
        if (!currentBatch || currentBatch.length === 0) {
            res.status(404).json({ error: 'Not found' });
            return;
        }

        if (currentBatch.status === 'concluido') {
            res.status(403).json({ error: 'Lotes concluídos não podem ser excluídos. Realize um ajuste de estoque manualmente.' });
            return;
        }

        const result = await query('DELETE FROM production_batches WHERE id = ? AND user_id = ?', [id, req.user.id]) as ResultSetHeader;
        if (result.affectedRows === 0) {
            res.status(404).json({ error: 'Not found' });
            return;
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete production batch' });
    }
};
