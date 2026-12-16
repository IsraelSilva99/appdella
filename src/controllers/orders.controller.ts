import { assertInternalTransition } from '../utils/internalOrderState';
import { BusinessError } from '../utils/checkoutRules';
import { Request, Response } from 'express';
import { query, getConnection } from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import { processOrderCompletion } from '../utils/orderProcessor';
import { recordOrderPaymentIdempotent } from '../services/orderPayment.service';
import { getRecipeFinancials } from '../utils/recipePriceCalculator';
import { validateOrder, throwIfInvalid } from '../utils/validation';

export const getOrders = async (req: AuthRequest, res: Response): Promise<void> => {
    const { start, end, limit } = req.query;

    // Fallback de segurança se o user não estiver no request
    if (!req.user || !req.user.id) {
        console.error('[GEORDERS ERROR] No user ID in request');
        res.status(401).json({ error: 'Não autorizado' });
        return;
    }

    try {
        let sql = `
            SELECT o.*, c.name as client_name 
            FROM orders o
            LEFT JOIN clients c ON o.client_id = c.id
            WHERE o.user_id = ?
        `;
        const params: any[] = [req.user.id];

        if (start && end) {
            sql += ' AND o.delivery_date BETWEEN ? AND ?';
            params.push(start, end);
        } else if (start) {
            sql += ' AND o.delivery_date >= ?';
            params.push(start);
        } else {
            sql += ' AND o.delivery_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
        }

        sql += ' ORDER BY o.delivery_date ASC';

        if (limit) {
            sql += ' LIMIT ?';
            params.push(parseInt(limit as string));
        }

        const orders = await query(sql, params) as any[];
        res.json(orders);
    } catch (err: any) {
        console.error('[GEORDERS ERROR]', err);
        res.status(500).json({
            error: 'Failed to fetch orders',
            details: process.env.NODE_ENV === 'development' ? err.message : undefined,
            stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
        });
    }
};

export const getOrderById = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const rows = await query(`
            SELECT o.*, c.name as client_name, c.phone as client_phone 
            FROM orders o
            JOIN clients c ON o.client_id = c.id
            WHERE o.id = ? AND o.user_id = ?
        `, [req.params.id, req.user.id]) as any[];

        if (!rows || rows.length === 0) {
            res.status(404).json({ error: 'Order not found' });
            return;
        }

        const items = await query(`
            SELECT oi.*, r.name as recipe_name 
            FROM order_items oi
            JOIN recipes r ON oi.recipe_id = r.id
            WHERE oi.order_id = ?
        `, [req.params.id]);

        const orderData = { ...rows[0], items };
        res.json(orderData);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch order details' });
    }
};

export const createOrder = async (req: AuthRequest, res: Response): Promise<void> => {
    if ((req.body.status != null && !['pending','orcamento'].includes(req.body.status)) ||
        (req.body.payment_status != null && !['pending','partial','paid'].includes(req.body.payment_status))) {
        res.status(400).json({ error: 'Status inválido.' }); return;
    }

    if (['shipping_cost','down_payment_amount'].some(key => !Number.isFinite(Number(req.body[key] ?? 0)) || Number(req.body[key] ?? 0) < 0)) {
        res.status(400).json({ error: 'Frete ou sinal inválido.' }); return;
    }
    let { client_id, delivery_date, items, notes, payment_status, shipping_cost, status, down_payment_amount } = req.body;
    const conn = await getConnection();
    let transactionActive = false;

    try {
        const errors = validateOrder(req.body);

        // Se client_id for 'balcao', removemos o erro de "ID numérico" manualmente, pois ele será convertido
        if (client_id === 'balcao') {
            const filteredErrors = errors.filter(e => e.field !== 'client_id');
            throwIfInvalid(filteredErrors);
        } else {
            throwIfInvalid(errors);
        }

        await conn.beginTransaction();
        transactionActive = true;

        if (client_id === 'balcao') {
            const [existing] = await conn.execute(
                "SELECT id FROM clients WHERE user_id = ? AND name = 'Venda Rápida (Balcão)' LIMIT 1",
                [req.user.id]
            ) as any;

            if (existing.length > 0) {
                client_id = existing[0].id;
            } else {
                const [created] = await conn.execute(
                    "INSERT INTO clients (user_id, name, phone) VALUES (?, 'Venda Rápida (Balcão)', 'N/A')",
                    [req.user.id]
                ) as any;
                client_id = created.insertId;
            }
        } else {
            // Verificar ownership e se o cliente não está arquivado
            const [clientCheck] = await conn.execute('SELECT id, is_archived FROM clients WHERE id = ? AND user_id = ?', [client_id, req.user.id]) as any[];
            if (!clientCheck || clientCheck.length === 0) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(403).json({ error: 'Cliente inválido ou não pertence a você.' });
                return;
            }
            if (Number(clientCheck[0].is_archived) === 1) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(400).json({ error: 'Este cliente está arquivado. Reative-o em Clientes antes de criar uma nova encomenda.' });
                return;
            }
        }

        let totalAmount = 0;
        const validatedItems = [];

        for (const item of items) {
            const financials = await getRecipeFinancials(item.recipe_id, req.user.id);
            if (!financials) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(403).json({ error: `Receita ${item.recipe_id} não encontrada ou não pertence a você.` });
                return;
            }

            let unitPrice = Number(item.unit_price);

            // Validação: Se o preço não for enviado ou for zero, usamos o preço técnico da Ficha Técnica
            // Se for enviado mas for suspeitamente baixo (ex: menos de 50% do custo), usamos o preço técnico
            // Isso previne fraudes em relatórios financeiros e garante integridade dos dados.
            if (!unitPrice || unitPrice <= 0) {
                unitPrice = financials.technicalPrice;
            } else if (unitPrice < financials.unitCost * 0.5) {
                console.warn(`[VALIDATION] Preço suspeito para receita ${item.recipe_id}: ${unitPrice}. Custo: ${financials.unitCost}`);
                unitPrice = financials.technicalPrice;
            }

            const quantity = Number(item.quantity) || 0;
            validatedItems.push({
                ...item,
                quantity,
                unit_price: unitPrice
            });
            totalAmount += quantity * unitPrice;
        }

        const finalShippingCost = Number(shipping_cost) || 0;
        const finalDownPayment = Number(down_payment_amount) || 0;
        totalAmount += finalShippingCost;
        if (finalDownPayment > totalAmount) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); } res.status(400).json({ error: 'Sinal não pode superar o total.' }); return;
        }

        const [result] = await conn.execute(
            'INSERT INTO orders (user_id, client_id, delivery_date, total_amount, notes, status, payment_status, shipping_cost, down_payment_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [req.user.id, client_id, delivery_date, totalAmount, notes, status || 'pending', payment_status || 'pending', finalShippingCost, finalDownPayment]
        ) as any;

        const orderId = result.insertId;

        for (const item of validatedItems) {
            await conn.execute(
                'INSERT INTO order_items (order_id, recipe_id, quantity, unit_price) VALUES (?, ?, ?, ?)',
                [orderId, item.recipe_id, item.quantity, item.unit_price]
            );
        }

        if (payment_status === 'partial' && finalDownPayment > 0) {
            await recordOrderPaymentIdempotent(conn, req.user.id, { id: orderId, total_amount: totalAmount, down_payment_amount: finalDownPayment }, 'deposit');
        } else if (payment_status === 'paid') {
            await recordOrderPaymentIdempotent(conn, req.user.id, { id: orderId, total_amount: totalAmount, down_payment_amount: finalDownPayment }, 'full');
        }

        await conn.commit();
        transactionActive = false;
        res.json({ success: true, id: orderId });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        if (err.name === 'ValidationException') {
            res.status(400).json({ error: 'Erro de validação', details: err.errors });
        } else {
            res.status(500).json({ error: 'Failed to create order' });
        }
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const updateOrderStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    if ((req.body.status != null && !['pending','completed','cancelled','orcamento'].includes(req.body.status)) ||
        (req.body.payment_status != null && !['pending','partial','paid'].includes(req.body.payment_status)) ||
        (req.body.payment_action != null && !['full','balance','none'].includes(req.body.payment_action))) {
        res.status(400).json({ error: 'Status inválido.' }); return;
    }

    const { status, payment_status, payment_action } = req.body;
    const conn = await getConnection();
    let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        const [orders] = await conn.execute<RowDataPacket[]>(
            'SELECT id, status, stock_applied_at, total_amount, down_payment_amount, payment_status FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
            [req.params.id, req.user.id]
        );
        if (!orders.length) throw new BusinessError('Encomenda não encontrada.', 404);
        const order = orders[0] as any;
        if (status) assertInternalTransition(order, status);

        if (status) {
            if (status === 'completed') {
                const result = await processOrderCompletion(conn, Number(req.params.id), req.user.id);
                if (payment_action === 'full' || payment_action === 'balance') {
                    await recordOrderPaymentIdempotent(conn, req.user.id, order, payment_action);
                    await conn.execute(
                        "UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, NOW()), down_payment_status = IF(down_payment_amount > 0, 'paid', down_payment_status) WHERE id = ? AND user_id = ?",
                        [req.params.id, req.user.id]
                    );
                }
                await conn.commit();
                transactionActive = false;
                res.json({ success: true, had_production: result.had_production });
                return;
            } else {
                await conn.execute(
                    'UPDATE orders SET status = ? WHERE id = ? AND user_id = ?',
                    [status, req.params.id, req.user.id]
                );
            }
        }

        if (payment_status) {
            let setQuery = 'UPDATE orders SET payment_status = ? WHERE id = ? AND user_id = ?';
            if (payment_status === 'paid') {
                setQuery = "UPDATE orders SET payment_status = ?, paid_at = COALESCE(paid_at, NOW()), down_payment_status = IF(down_payment_amount > 0, 'paid', down_payment_status) WHERE id = ? AND user_id = ?";
                await recordOrderPaymentIdempotent(conn, req.user.id, order, 'full');
            } else if (payment_status === 'partial') {
                setQuery = "UPDATE orders SET payment_status = ?, down_payment_status = 'paid' WHERE id = ? AND user_id = ?";
                await recordOrderPaymentIdempotent(conn, req.user.id, order, 'deposit');
            } else if (payment_status === 'pending') {
                setQuery = "UPDATE orders SET payment_status = ?, paid_at = NULL, down_payment_status = 'pending' WHERE id = ? AND user_id = ?";
                await conn.execute(
                    "DELETE FROM transactions WHERE user_id = ? AND order_id = ? AND idempotency_key LIKE 'order_payment:%'",
                    [req.user.id, req.params.id]
                );
            }
            await conn.execute(setQuery, [payment_status, req.params.id, req.user.id]);
        }

        await conn.commit();
        transactionActive = false;
        res.json({ success: true });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(err instanceof BusinessError ? err.status : 500).json({ error: err instanceof BusinessError ? err.message : 'Failed to update order status' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

async function revertCompletedBatchesForOrder(conn: any, userId: number, orderId: number): Promise<void> {
    const [completedBatches] = await conn.execute(
        "SELECT id FROM production_batches WHERE order_id = ? AND user_id = ? AND status = 'concluido' FOR UPDATE",
        [orderId, userId]
    ) as RowDataPacket[][];
    for (const batch of completedBatches) {
        const batchId = Number(batch.id);
        const [batchMovements] = await conn.execute(
            "SELECT id, ingredient_id, quantity FROM stock_movements WHERE user_id = ? AND batch_id = ? AND type = 'OUT' AND reversed_at IS NULL",
            [userId, batchId]
        ) as RowDataPacket[][];
        for (const mv of batchMovements) {
            const qty = Number(mv.quantity) || 0;
            if (qty <= 0) continue;
            await conn.execute(
                'UPDATE ingredients SET stock_quantity = stock_quantity + ? WHERE id = ? AND user_id = ?',
                [qty, mv.ingredient_id, userId]
            );
            await conn.execute(
                "INSERT INTO stock_movements (user_id, order_id, batch_id, ingredient_id, type, quantity, notes) VALUES (?, ?, ?, ?, 'IN', ?, ?)",
                [userId, orderId, batchId, mv.ingredient_id, qty, `Estorno Pedido #${orderId} (Lote #${batchId})`]
            );
            await conn.execute(
                'UPDATE stock_movements SET reversed_at = NOW() WHERE id = ? AND user_id = ?',
                [mv.id, userId]
            );
        }
        await conn.execute(
            'DELETE FROM transactions WHERE user_id = ? AND batch_id = ?',
            [userId, batchId]
        );
        await conn.execute(
            "UPDATE production_batches SET status = 'cancelado' WHERE id = ? AND user_id = ?",
            [batchId, userId]
        );
    }
}

export const refundOrder = async (req: AuthRequest, res: Response): Promise<void> => {
    const conn = await getConnection();
    let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        const orderId = Number(req.params.id);
        const [orders] = await conn.execute<RowDataPacket[]>(
            'SELECT id, status, stock_applied_at FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
            [orderId, req.user.id]
        );
        if (!orders.length) throw new BusinessError('Encomenda não encontrada.', 404);

        const order = orders[0] as any;
        if (order.status !== 'completed') {
            throw new BusinessError('Apenas encomendas concluídas podem ser estornadas.', 400);
        }

        // 1. Reverter apenas as baixas diretas de estoque do ciclo atual (usando order_id + reversed_at IS NULL)
        if (order.stock_applied_at) {
            const [movements] = await conn.execute<RowDataPacket[]>(
                "SELECT id, ingredient_id, quantity FROM stock_movements WHERE user_id = ? AND order_id = ? AND type = 'OUT' AND reversed_at IS NULL",
                [req.user.id, orderId]
            );
            for (const mv of movements) {
                const qty = Number(mv.quantity) || 0;
                if (qty <= 0) continue;
                await conn.execute(
                    'UPDATE ingredients SET stock_quantity = stock_quantity + ? WHERE id = ? AND user_id = ?',
                    [qty, mv.ingredient_id, req.user.id]
                );
                await conn.execute(
                    "INSERT INTO stock_movements (user_id, order_id, ingredient_id, type, quantity, notes) VALUES (?, ?, ?, 'IN', ?, ?)",
                    [req.user.id, orderId, mv.ingredient_id, qty, `Estorno Pedido #${orderId}`]
                );
                await conn.execute(
                    'UPDATE stock_movements SET reversed_at = NOW() WHERE id = ? AND user_id = ?',
                    [mv.id, req.user.id]
                );
            }
        }

        // 1b. Reverter lotes de produção concluídos vinculados a esta encomenda (usando batch_id + reversed_at IS NULL)
        await revertCompletedBatchesForOrder(conn, req.user.id, orderId);

        // 2. Remover lançamentos financeiros vinculados a esta encomenda (por coluna dedicada order_id, sem tocar lançamentos manuais)
        await conn.execute(
            'DELETE FROM transactions WHERE user_id = ? AND order_id = ?',
            [req.user.id, orderId]
        );

        // 3. Reabrir encomenda como pendente (sem estoque aplicado e sem pagamento)
        await conn.execute(
            "UPDATE orders SET status = 'pending', stock_applied_at = NULL, payment_status = 'pending', paid_at = NULL, down_payment_status = 'pending' WHERE id = ? AND user_id = ?",
            [orderId, req.user.id]
        );

        await conn.commit();
        transactionActive = false;
        res.json({ success: true, message: 'Encomenda estornada com sucesso. Lançamentos e estoque revertidos.' });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('[REFUND ORDER ERROR]', err);
        res.status(err instanceof BusinessError ? err.status : 500).json({
            error: err instanceof BusinessError ? err.message : 'Erro ao estornar encomenda'
        });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};


export const deleteOrder = async (req: AuthRequest, res: Response): Promise<void> => {
    const conn = await getConnection();
    let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        // Verificar a existência e status da encomenda
        const [orders] = await conn.execute(
            'SELECT id, status, stock_applied_at FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
            [req.params.id, req.user?.id]
        ) as any;

        if (orders.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(404).json({ error: 'Encomenda não encontrada' });
            return;
        }

        const order = orders[0];

        const [online] = await conn.execute<RowDataPacket[]>('SELECT id FROM online_orders WHERE internal_order_id = ? AND user_id = ?', [req.params.id, req.user.id]);
        if (online.length) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(409).json({ error: 'Encomenda vinculada a pedido online. Cancele-a em vez de excluir.' });
            return;
        }

        if (order.status === 'completed' || order.stock_applied_at) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(403).json({ error: 'Encomenda concluída não pode ser excluída; requer operação explícita de estorno.' });
            return;
        }

        // Reverter eventuais lotes de produção concluídos vinculados antes de desvincular (evita despesa e baixa órfãs)
        await revertCompletedBatchesForOrder(conn, req.user.id, Number(req.params.id));

        // Desvincular lotes de produção abertos/cancelados
        await conn.execute(
            'UPDATE production_batches SET order_id = NULL WHERE order_id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );

        // Remover lançamentos financeiros vinculados a esta encomenda (ex.: sinal pago antes de excluir) para não deixar órfãos
        await conn.execute(
            'DELETE FROM transactions WHERE user_id = ? AND order_id = ?',
            [req.user?.id, req.params.id]
        );

        // Excluir a encomenda (Os itens em order_items serão excluídos automaticamente pelo ON DELETE CASCADE do banco de dados)
        await conn.execute(
            'DELETE FROM orders WHERE id = ? AND user_id = ?',
            [req.params.id, req.user?.id]
        );

        await conn.commit();
        transactionActive = false;
        res.json({ success: true, message: 'Encomenda excluída com sucesso' });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('[DELETE ORDER ERROR]', err);
        res.status(err.code === 'ER_ROW_IS_REFERENCED_2' ? 409 : 500).json({ error: err.code === 'ER_ROW_IS_REFERENCED_2' ? 'Encomenda vinculada a pedido online. Cancele-a em vez de excluir.' : 'Erro ao excluir a encomenda' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};
