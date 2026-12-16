import { Response } from 'express';
import pool, { query, getConnection } from '../../db';
import * as validation from '../utils/validation.js';
import { calculateCost } from '../utils/unitConverter.js';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import { updateRecipeCostCache, computeRecipeCost } from '../services/recipeCost.service';
import { FREE_LIMITS, getSubscriptionState } from '../utils/subscription.js';

/**
 * Verifica se a inclusão da sub-receita geraria um loop infinito
 */
async function hasCircularReference(targetRecipeId: number, recipeToIncludeId: number, userId: number, visited = new Set<number>()): Promise<boolean> {
    if (recipeToIncludeId === targetRecipeId) return true;
    if (visited.has(recipeToIncludeId)) return false;
    visited.add(recipeToIncludeId);

    const components: any = await query(`
        SELECT ri.sub_recipe_id 
        FROM recipe_ingredients ri 
        JOIN recipes r ON r.id = ri.sub_recipe_id 
        WHERE ri.recipe_id = ? AND ri.sub_recipe_id IS NOT NULL AND r.user_id = ?
    `, [recipeToIncludeId, userId]);

    for (const comp of components) {
        if (comp.sub_recipe_id === targetRecipeId) return true;
        if (await hasCircularReference(targetRecipeId, comp.sub_recipe_id, userId, visited)) return true;
    }
    return false;
}

export const getRecipes = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        // Query única — custo já está pré-calculado em calculated_total_cost/calculated_unit_cost.
        // Zerou o N+1: 50 receitas = 1 query, ~10ms, independente do volume.
        const recipes = await query(`
            SELECT r.*, c.name as category_name, c.color as category_color,
                   r.calculated_total_cost as total_cost,
                   r.calculated_unit_cost  as unit_cost
            FROM recipes r
            LEFT JOIN categories c ON r.category_id = c.id
            WHERE r.user_id = ? 
            ORDER BY r.created_at DESC
        `, [req.user.id]);

        res.json(recipes);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch recipes' });
    }
};

export const getRecipeById = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [recipe]: any = await query('SELECT *, calculated_total_cost as total_cost, calculated_unit_cost as unit_cost FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
        if (!recipe) {
            res.status(404).json({ error: 'Receita não encontrada' });
            return;
        }

        const components = await query(`
            SELECT ri.*, 
                   i.name as ingredient_name, i.unit as ingredient_unit, i.price_unit as ingredient_price,
                   sr.name as sub_recipe_name, sr.yield_unit as sub_recipe_unit
            FROM recipe_ingredients ri
            LEFT JOIN ingredients i ON ri.ingredient_id = i.id
            LEFT JOIN recipes sr ON ri.sub_recipe_id = sr.id
            WHERE ri.recipe_id = ?
        `, [req.params.id]);

        // Para o detalhe individual, recalculamos em tempo real para mostrar custo por item
        // (aceitável: é 1 receita, não uma lista)
        const componentsWithCost = await Promise.all((components as any[]).map(async (comp) => {
            let cost = 0;
            if (comp.ingredient_id) {
                cost = calculateCost(comp.quantity, comp.unit, comp.ingredient_price, comp.ingredient_unit) || 0;
            } else if (comp.sub_recipe_id) {
                const subCost = await computeRecipeCost(comp.sub_recipe_id, req.user.id);
                const [subRec]: any = await query('SELECT yield_amount, yield_unit FROM recipes WHERE id = ? AND user_id = ?', [comp.sub_recipe_id, req.user.id]);
                const pricePerUnit = subCost / subRec.yield_amount;
                cost = calculateCost(comp.quantity, comp.unit, pricePerUnit, subRec.yield_unit) || 0;
            }
            return { ...comp, cost };
        }));

        res.json({ ...recipe, ingredients: componentsWithCost });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch recipe' });
    }
};

export const createRecipe = async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validation.validateRecipe(req.body);
    if (errors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: errors });
        return;
    }

    const userRows = await query('SELECT is_pro, pro_expires_at FROM users WHERE id = ?', [req.user.id]) as any[];
    const subscription = getSubscriptionState(userRows[0]);

    if (!subscription.isActive) {
        const countRows = await query('SELECT COUNT(*) as count FROM recipes WHERE user_id = ?', [req.user.id]) as any[];
            if (countRows[0].count >= FREE_LIMITS.recipes) {
                res.status(403).json({
                    code: 'PLAN_LIMIT_REACHED',
                    error: 'Limite atingido',
                    details: `Você atingiu o limite de ${FREE_LIMITS.recipes} receitas do plano gratuito. Faça o upgrade para o Plano Pro para receitas ilimitadas!`
                });
                return;
        }
    }

    const {
        name, description, instructions, category_id, yield_amount, yield_unit,
        labor_time_minutes, labor_cost_per_hour, overhead_percentage,
        profit_margin_percent, tax_percentage, em_destaque, ingredients
    } = req.body;

    const conn = await getConnection();
let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        // Validar ownership de ingredientes e sub-receitas
        const ingIds = ingredients.filter((i: any) => i.ingredient_id).map((i: any) => i.ingredient_id);
        if (ingIds.length > 0) {
            const [ingCheck] = await conn.execute(`SELECT id FROM ingredients WHERE id IN (${ingIds.map(() => '?').join(',')}) AND user_id = ?`, [...ingIds, req.user.id]) as any[];
            if (ingCheck.length !== new Set(ingIds).size) {
                throw new Error('Um ou mais ingredientes não pertencem a você.');
            }
        }

        const subRecIds = ingredients.filter((i: any) => i.sub_recipe_id).map((i: any) => i.sub_recipe_id);
        if (subRecIds.length > 0) {
            const [subRecCheck] = await conn.execute(`SELECT id FROM recipes WHERE id IN (${subRecIds.map(() => '?').join(',')}) AND user_id = ?`, [...subRecIds, req.user.id]) as any[];
            if (subRecCheck.length !== new Set(subRecIds).size) {
                throw new Error('Uma ou mais sub-receitas não pertencem a você.');
            }
        }

        // Validação XOR
        for (const ing of ingredients) {
            const hasIng = !!ing.ingredient_id;
            const hasSub = !!ing.sub_recipe_id;
            if (hasIng === hasSub) {
                throw new Error('Cada item da receita deve ser um ingrediente OU uma sub-receita, mas não ambos ou nenhum.');
            }
        }

        if (category_id) {
            const [catCheck] = await conn.execute('SELECT id FROM categories WHERE id = ? AND user_id = ?', [category_id, req.user.id]) as any[];
            if (catCheck.length === 0) {
                throw new Error('A categoria informada não pertence a você.');
            }
        }

        // Verificar circularidade antes de inserir qualquer coisa (simulação de ID temporário não é possível, mas podemos checar se sub_recipe_id contém a futura receita - impossível em criação direta, exceto se houver outro loop)
        // Na criação, o único risco é se auto-referenciar (id indefinido ainda) ou referenciar algo que já a referencia (impossível pois a receita ainda não existe). 
        // Portanto, na criação apenas impedimos auto-seleção (id=id) se o front mandar o mesmo ID (mas não tem ID ainda).

        const [result] = await conn.execute(
            `INSERT INTO recipes (
                user_id, name, description, instructions, category_id, yield_amount, yield_unit, 
                labor_time_minutes, labor_cost_per_hour, overhead_percentage, profit_margin_percent, tax_percentage, em_destaque
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                req.user.id, name, description || null, instructions || null, category_id || null, yield_amount, yield_unit,
                labor_time_minutes || 0, labor_cost_per_hour || 0, overhead_percentage || 0,
                profit_margin_percent, tax_percentage || 0, em_destaque || false
            ]
        ) as any;

        const recipeId = result.insertId;

        for (const ing of ingredients) {
            await conn.execute(
                'INSERT INTO recipe_ingredients (recipe_id, ingredient_id, sub_recipe_id, quantity, unit) VALUES (?, ?, ?, ?, ?)',
                [recipeId, ing.ingredient_id || null, ing.sub_recipe_id || null, ing.quantity, ing.unit || null]
            );
        }

        await conn.commit();
        transactionActive = false;

        // Aguardar cálculo do custo antes de responder para o card da receita já exibir valores reais sem precisar recarregar
        try {
            await updateRecipeCostCache(recipeId, req.user.id);
        } catch (err) {
            console.error(`[COST-CACHE] Erro ao calcular custo da nova receita ${recipeId}:`, err);
        }

        res.json({ id: recipeId, success: true });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(500).json({ error: 'Failed to create recipe' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const updateRecipe = async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validation.validateRecipe(req.body);
    if (errors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: errors });
        return;
    }

    const recipeId = Number(req.params.id);
    const {
        name, description, instructions, category_id, yield_amount, yield_unit,
        labor_time_minutes, labor_cost_per_hour, overhead_percentage,
        profit_margin_percent, tax_percentage, em_destaque, ingredients
    } = req.body;

    // Verificar Circularidade e XOR
    for (const ing of ingredients) {
        const hasIng = !!ing.ingredient_id;
        const hasSub = !!ing.sub_recipe_id;
        if (hasIng === hasSub) {
            res.status(400).json({ error: 'Cada item da receita deve ser um ingrediente OU uma sub-receita, mas não ambos ou nenhum.' });
            return;
        }

        if (ing.sub_recipe_id) {
            const hasLoop = await hasCircularReference(recipeId, ing.sub_recipe_id, req.user.id);
            if (hasLoop || ing.sub_recipe_id === recipeId) {
                res.status(400).json({ error: `Loop infinito detectado! A sub-receita ID ${ing.sub_recipe_id} já inclui (direta ou indiretamente) a receita ID ${recipeId}.` });
                return;
            }
        }
    }

    const conn = await getConnection();
let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        // Validar propriedade da receita
        const [recipeCheck] = await conn.execute('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [recipeId, req.user.id]) as any[];
        if (!recipeCheck || recipeCheck.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }

            res.status(403).json({ error: 'Receita não encontrada ou não pertence a você' });
            return;
        }

        // Validar ownership de ingredientes e sub-receitas
        const ingIds = ingredients.filter((i: any) => i.ingredient_id).map((i: any) => i.ingredient_id);
        if (ingIds.length > 0) {
            const [ingCheck] = await conn.execute(`SELECT id FROM ingredients WHERE id IN (${ingIds.map(() => '?').join(',')}) AND user_id = ?`, [...ingIds, req.user.id]) as any[];
            if (ingCheck.length !== new Set(ingIds).size) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(403).json({ error: 'Um ou mais ingredientes não pertencem a você.' });
                return;
            }
        }

        const subRecIds = ingredients.filter((i: any) => i.sub_recipe_id).map((i: any) => i.sub_recipe_id);
        if (subRecIds.length > 0) {
            const [subRecCheck] = await conn.execute(`SELECT id FROM recipes WHERE id IN (${subRecIds.map(() => '?').join(',')}) AND user_id = ?`, [...subRecIds, req.user.id]) as any[];
            if (subRecCheck.length !== new Set(subRecIds).size) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(403).json({ error: 'Uma ou mais sub-receitas não pertencem a você.' });
                return;
            }
        }

        if (category_id) {
            const [catCheck] = await conn.execute('SELECT id FROM categories WHERE id = ? AND user_id = ?', [category_id, req.user.id]) as any[];
            if (catCheck.length === 0) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(403).json({ error: 'A categoria informada não pertence a você.' });
                return;
            }
        }

        await conn.execute(
            `UPDATE recipes SET
                name = ?, description = ?, instructions = ?, category_id = ?, yield_amount = ?, yield_unit = ?,
                labor_time_minutes = ?, labor_cost_per_hour = ?, overhead_percentage = ?,
                profit_margin_percent = ?, tax_percentage = ?, em_destaque = ?
            WHERE id = ? AND user_id = ?`,
            [
                name, description || null, instructions || null, category_id || null, yield_amount, yield_unit,
                labor_time_minutes || 0, labor_cost_per_hour || 0, overhead_percentage || 0,
                profit_margin_percent, tax_percentage || 0, em_destaque || false, recipeId, req.user.id
            ]
        );

        await conn.execute('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [recipeId]);

        for (const ing of ingredients) {
            await conn.execute(
                'INSERT INTO recipe_ingredients (recipe_id, ingredient_id, sub_recipe_id, quantity, unit) VALUES (?, ?, ?, ?, ?)',
                [recipeId, ing.ingredient_id || null, ing.sub_recipe_id || null, ing.quantity, ing.unit || null]
            );
        }

        await conn.commit();
        transactionActive = false;

        // Aguardar recálculo do custo antes de responder para a UI refletir os valores atualizados imediatamente
        try {
            await updateRecipeCostCache(recipeId, req.user.id);
        } catch (err) {
            console.error(`[COST-CACHE] Erro ao recalcular custo da receita ${recipeId}:`, err);
        }

        res.json({ success: true });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(500).json({ error: 'Failed to update recipe' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const deleteRecipe = async (req: AuthRequest, res: Response): Promise<void> => {
    const conn = await getConnection();
    let transactionActive = false;
    const recipeId = req.params.id;

    try {
        // Validar propriedade da receita
        const [recipeCheck]: any = await conn.execute('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [recipeId, req.user.id]);
        if (!recipeCheck || recipeCheck.length === 0) {

            res.status(403).json({ error: 'Receita não encontrada ou não pertence a você' });
            return;
        }

        // Verificar se é usada como sub-receita em outra antes de excluir
        const [usedAsSub]: any = await conn.execute('SELECT r.name FROM recipe_ingredients ri JOIN recipes r ON ri.recipe_id = r.id WHERE ri.sub_recipe_id = ?', [recipeId]);
        if (usedAsSub.length > 0) {
            const names = usedAsSub.map((r: any) => r.name).join(', ');

            res.status(400).json({ error: `Não é possível excluir pois esta receita é usada como ingrediente em: ${names}` });
            return;
        }

        const [orderItems]: any = await conn.execute('SELECT id FROM order_items WHERE recipe_id = ?', [recipeId]);
        if (orderItems.length > 0) {
            res.status(409).json({ error: 'Não é possível excluir esta receita pois ela está vinculada a encomendas registradas.' });
            return;
        }

        const [onlineItems]: any = await conn.execute('SELECT id FROM online_order_items WHERE recipe_id = ?', [recipeId]);
        if (onlineItems.length > 0) {
            res.status(409).json({ error: 'Não é possível excluir esta receita pois ela está vinculada a pedidos online registrados.' });
            return;
        }

        const [batches]: any = await conn.execute('SELECT id FROM production_batches WHERE recipe_id = ? AND user_id = ?', [recipeId, req.user.id]);
        if (batches.length > 0) {
            const batchIds = batches.slice(0, 3).map((b: any) => `#${b.id}`).join(', ');
            res.status(409).json({
                error: `Não é possível excluir esta receita pois ela está vinculada a ${batches.length} lote(s) de produção (${batchIds}).`
            });
            return;
        }

        const [menuRefs]: any = await conn.execute(
            'SELECT DISTINCT m.title FROM menu_items mi JOIN menu_sections ms ON ms.id = mi.section_id JOIN menus m ON m.id = ms.menu_id WHERE mi.recipe_id = ? AND m.user_id = ?',
            [recipeId, req.user.id]
        );
        if (menuRefs.length > 0) {
            const titles = menuRefs.map((m: any) => `"${m.title}"`).join(', ');
            res.status(409).json({
                error: `Não é possível excluir esta receita pois ela aparece no(s) cardápio(s): ${titles}. Remova o item em "Meu Cardápio" antes de excluir.`
            });
            return;
        }

        await conn.beginTransaction();
        transactionActive = true;
        await conn.execute('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [recipeId]);
        await conn.execute('DELETE FROM recipes WHERE id = ? AND user_id = ?', [recipeId, req.user.id]);
        await conn.commit();
        transactionActive = false;

        res.json({ success: true });
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        if (err?.code === 'ER_ROW_IS_REFERENCED_2') {
            res.status(409).json({ error: 'Não é possível excluir esta receita pois ela possui vínculos ativos (lotes, encomendas ou cardápio).' });
            return;
        }
        res.status(500).json({ error: 'Erro ao excluir receita' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const updateAvailability = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const recipeId = req.params.id;
        const { is_available, unavailable_reason } = req.body;
        const userId = req.user.id;

        const [recipes]: any = await pool.query('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [recipeId, userId]);
        if (recipes.length === 0) {
            res.status(404).json({ error: 'Receita não encontrada' });
            return;
        }

        await pool.execute(
            `INSERT INTO recipe_availability (recipe_id, is_available, unavailable_reason) 
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE is_available = VALUES(is_available), unavailable_reason = VALUES(unavailable_reason)`,
            [recipeId, is_available, unavailable_reason || null]
        );

        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update availability' });
    }
};
