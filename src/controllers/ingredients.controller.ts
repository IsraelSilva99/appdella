import { Response } from 'express';
import { query } from '../../db';
import * as validation from '../utils/validation.js';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import { recalculateAffectedRecipes } from '../services/recipeCost.service';
import { getSubscriptionState, FREE_LIMITS } from '../utils/subscription.js';
import { normalizeUnit } from '../utils/unitConverter';

export const getIngredients = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const ingredients = await query(`
      SELECT i.*, c.name as category_name, c.color as category_color 
      FROM ingredients i 
      LEFT JOIN categories c ON i.category_id = c.id 
      WHERE i.user_id = ?
      ORDER BY i.name ASC
    `, [req.user.id]);
        res.json(ingredients);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch ingredients' });
    }
};

export const createIngredient = async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validation.validateIngredient(req.body);
    if (errors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: errors });
        return;
    }

    const { name, price_unit, unit, category_id, min_stock_alert, type } = req.body;
    const normalizedUnit = normalizeUnit(unit);
    if (!normalizedUnit) {
        res.status(400).json({ error: `Unidade inválida: "${unit}". Use kg, g, mg, L, ml, un, m ou cm.` });
        return;
    }

    try {
        // Verificar Limite para usuários Free
        const userRows = await query('SELECT is_pro, pro_expires_at FROM users WHERE id = ?', [req.user.id]) as any[];
        const subscription = getSubscriptionState(userRows[0]);

        if (!subscription.isActive) {
            const countRows = await query('SELECT COUNT(*) as count FROM ingredients WHERE user_id = ?', [req.user.id]) as any[];
            if (countRows[0].count >= FREE_LIMITS.ingredients) {
                res.status(403).json({
                    code: 'PLAN_LIMIT_REACHED',
                    error: 'Limite atingido',
                    details: `Você atingiu o limite de ${FREE_LIMITS.ingredients} ingredientes do plano gratuito. Faça o upgrade para o Plano Pro para cadastros ilimitados!`
                });
                return;
            }
        }

        if (category_id) {
            const catRows = await query('SELECT id FROM categories WHERE id = ? AND user_id = ?', [category_id, req.user.id]) as any[];
            if (catRows.length === 0) {
                res.status(403).json({ error: 'Categoria inválida ou não pertence a você.' });
                return;
            }
        }

        const result = await query(`
      INSERT INTO ingredients (user_id, name, price_unit, unit, category_id, min_stock_alert, type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [req.user.id, name, price_unit, normalizedUnit, category_id || null, min_stock_alert || 0, type || 'ingredient']) as ResultSetHeader;

        res.json({ id: result.insertId, ...req.body, unit: normalizedUnit });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create ingredient' });
    }
};

export const updateIngredient = async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validation.validateIngredient(req.body);
    if (errors.length) { res.status(400).json({ error: 'Dados inválidos', details: errors }); return; }
    const { id } = req.params;
    const { name, price_unit, unit, category_id, min_stock_alert, type } = req.body;
    const normalizedUnit = normalizeUnit(unit);
    if (!normalizedUnit) {
        res.status(400).json({ error: `Unidade inválida: "${unit}". Use kg, g, mg, L, ml, un, m ou cm.` });
        return;
    }

    try {
        const ingredients = await query('SELECT * FROM ingredients WHERE id = ? AND user_id = ?', [id, req.user.id]) as RowDataPacket[];
        const ingredient = ingredients[0];

        if (!ingredient) {
            res.status(404).json({ error: 'Ingredient not found' });
            return;
        }

        if (ingredient.price_unit !== price_unit) {
            await query('INSERT INTO price_history (ingredient_id, old_price, new_price) VALUES (?, ?, ?)',
                [id, ingredient.price_unit, price_unit]);
        }

        if (category_id) {
            const catRows = await query('SELECT id FROM categories WHERE id = ? AND user_id = ?', [category_id, req.user.id]) as any[];
            if (catRows.length === 0) {
                res.status(403).json({ error: 'Categoria inválida ou não pertence a você.' });
                return;
            }
        }

        const normalizedUnit = normalizeUnit(unit);
        if (!normalizedUnit) {
            res.status(400).json({ error: `Unidade inválida: "${unit}". Use kg, g, mg, L, ml, un, m ou cm.` });
            return;
        }

        await query(`
      UPDATE ingredients 
      SET name = ?, price_unit = ?, unit = ?, category_id = ?, min_stock_alert = ?, type = ?
      WHERE id = ? AND user_id = ?
    `, [name, price_unit, normalizedUnit, category_id || null, min_stock_alert || 0, type || 'ingredient', id, req.user.id]);

        // Se o preço foi alterado, recalcular custos de todas as receitas afetadas em background.
        // A cascata para receitas-pai (sub-receitas) acontece automaticamente dentro do service.
        if (ingredient.price_unit !== price_unit) {
            recalculateAffectedRecipes(Number(id), req.user.id).catch(err =>
                console.error(`[COST-CACHE] Erro ao recalcular receitas após atualizar ingrediente ${id}:`, err)
            );
        }

        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update ingredient' });
    }
};

export const deleteIngredient = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
        const usage = await query(
            'SELECT DISTINCT r.name FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE ri.ingredient_id = ? AND r.user_id = ?',
            [id, req.user.id]
        ) as RowDataPacket[];

        if (usage.length > 0) {
            const recipeNames = usage.slice(0, 3).map((r: any) => `"${r.name}"`).join(', ');
            const extra = usage.length > 3 ? ` e mais ${usage.length - 3}` : '';
            res.status(409).json({
                error: `Não é possível excluir este insumo pois ele está em uso na(s) receita(s): ${recipeNames}${extra}. Remova-o dessas receitas antes de excluir.`
            });
            return;
        }

        const result = await query('DELETE FROM ingredients WHERE id = ? AND user_id = ?', [id, req.user.id]) as ResultSetHeader;

        if (result.affectedRows === 0) {
            res.status(404).json({ error: 'Not found' });
            return;
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete ingredient' });
    }
};
