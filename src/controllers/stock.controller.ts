import { Response } from 'express';
import { query, getConnection, default as pool } from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

import { validateStockMovement, ValidationException } from '../utils/validation';
import { eventBus } from '../../server';
import { recalculateAffectedRecipes } from '../services/recipeCost.service';

export const createMovement = async (req: AuthRequest, res: Response): Promise<void> => {
    const { ingredient_id, type, quantity, notes, total_cost } = req.body;
    const conn = await getConnection();
    let transactionActive = false;

    try {
        const errors = validateStockMovement(req.body);
        if (total_cost !== undefined && total_cost !== null) {
            if (isNaN(Number(total_cost)) || Number(total_cost) < 0 || !Number.isFinite(Number(total_cost))) {
                errors.push({ field: 'total_cost', message: 'Custo total deve ser um número finito e positivo' });
            }
        }

        if (errors.length > 0) {
            res.status(400).json({ error: 'Validação falhou', details: errors });
            return;
        }

        const numIngredientId = Number(ingredient_id);
        const numQuantity = Number(quantity);

        await conn.beginTransaction();
        transactionActive = true;

        // Validar e Lockar Ingrediente
        const [ingData] = await conn.execute<RowDataPacket[]>(
            'SELECT stock_quantity, price_unit FROM ingredients WHERE id = ? AND user_id = ? FOR UPDATE',
            [numIngredientId, req.user.id]
        );

        if (ingData.length === 0) {
            throw new Error('Ingrediente não encontrado ou não pertence a você');
        }

        await conn.execute(
            'INSERT INTO stock_movements (user_id, ingredient_id, type, quantity, notes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, numIngredientId, type, numQuantity, notes]
        );

        let priceChanged = false;

        if (type === 'IN') {
            const currentStock = Number(ingData[0].stock_quantity);
            const currentPriceUnit = Number(ingData[0].price_unit);
            let newPriceUnit = currentPriceUnit;

            // Se a entrada informou um valor financeiro total de compra
            if (total_cost !== undefined && total_cost !== null && Number(total_cost) >= 0) {
                const purchasedUnitCost = Number(total_cost) / numQuantity;

                if (currentStock <= 0) {
                    // REGRA 1: Estoque passado estava zerado ou negativo. Assume novo custo absoluto.
                    newPriceUnit = purchasedUnitCost;
                } else {
                    // REGRA 2: Estoque passado era positivo. Média ponderada.
                    const currentTotalValue = currentStock * currentPriceUnit;
                    const newTotalValue = currentTotalValue + Number(total_cost);
                    const newTotalStock = currentStock + numQuantity;

                    newPriceUnit = newTotalValue / Math.max(newTotalStock, 0.001); // Prevê divisão / 0
                }

                if (currentPriceUnit !== newPriceUnit) {
                    await conn.execute(
                        'INSERT INTO price_history (ingredient_id, old_price, new_price) VALUES (?, ?, ?)',
                        [numIngredientId, currentPriceUnit, newPriceUnit]
                    );
                    priceChanged = true;
                }
            }

            await conn.execute(
                'UPDATE ingredients SET stock_quantity = stock_quantity + ?, price_unit = ? WHERE id = ?',
                [numQuantity, newPriceUnit, numIngredientId]
            );
        } else if (type === 'OUT') {
            await conn.execute(
                'UPDATE ingredients SET stock_quantity = stock_quantity - ? WHERE id = ?',
                [numQuantity, numIngredientId]
            );
        }

        await conn.commit();
        transactionActive = false;

        // Emitir SSE para atualizar alertas de estoque em tempo real
        eventBus.emitToUser(req.user.id, 'stock_updated', {
            ingredient_id,
            type,
            quantity
        });

        // Background / Efeito Cascata de Recálculo (Para não travar a UI)
        if (priceChanged) {
            recalculateAffectedRecipes(numIngredientId, req.user.id).catch(err =>
                console.error(`[COST-CACHE] Erro ao recalcular receitas após CMP de estoque (Insumo: ${ingredient_id}):`, err)
            );
        }



        res.json({ success: true });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(500).json({ error: 'Failed to update stock' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const getMovements = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const movements = await query(`
      SELECT sm.*, i.name as ingredient_name, i.unit as ingredient_unit
      FROM stock_movements sm
      JOIN ingredients i ON sm.ingredient_id = i.id
      WHERE sm.user_id = ?
      ORDER BY sm.created_at DESC
      LIMIT 100
    `, [req.user.id]);
        res.json(movements);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch movements' });
    }
};

export const getLowStock = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const lowStock = await query(`
      SELECT id, name, stock_quantity, min_stock_alert, unit
      FROM ingredients
      WHERE user_id = ? AND stock_quantity <= min_stock_alert AND min_stock_alert > 0
      ORDER BY (stock_quantity / NULLIF(min_stock_alert, 0)) ASC
    `, [req.user.id]);
        res.json(lowStock);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch low stock' });
    }
};

export const generateShoppingList = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const lowStockItems = await query(`
      SELECT 
        i.id, i.name, i.stock_quantity, i.min_stock_alert, i.unit, i.price_unit,
        c.id as category_id, c.name as category_name, c.color as category_color
      FROM ingredients i
      LEFT JOIN categories c ON i.category_id = c.id
      WHERE i.user_id = ? AND i.stock_quantity <= i.min_stock_alert AND i.min_stock_alert > 0
      ORDER BY c.name, i.name
    `, [req.user.id]) as RowDataPacket[];

        const groupedByCategory: Record<string, any[]> = {};
        let totalEstimatedCost = 0;

        lowStockItems.forEach((item: any) => {
            const categoryName = item.category_name || 'Sem Categoria';

            if (!groupedByCategory[categoryName]) {
                groupedByCategory[categoryName] = [];
            }

            const quantityNeeded = Math.max(item.min_stock_alert - item.stock_quantity, 0);
            const estimatedCost = quantityNeeded * item.price_unit;
            totalEstimatedCost += estimatedCost;

            groupedByCategory[categoryName].push({
                id: item.id,
                name: item.name,
                currentStock: item.stock_quantity,
                minStock: item.min_stock_alert,
                quantityNeeded,
                unit: item.unit,
                priceUnit: item.price_unit,
                estimatedCost
            });
        });

        const categorizedList = Object.entries(groupedByCategory).map(([categoryName, items]) => ({
            categoryName,
            categoryColor: items[0]?.category_color || '#6B7280',
            items
        }));

        res.json({
            categories: categorizedList,
            totalItems: lowStockItems.length,
            totalEstimatedCost,
            generatedAt: new Date().toISOString()
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to generate shopping list' });
    }
};
