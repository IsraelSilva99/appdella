/**
 * recipeCost.service.ts
 *
 * Responsável por calcular e persistir o custo de receitas em cache.
 *
 * Problema N+1 anterior: getRecipes fazia 2+ queries POR receita em um loop.
 * Solução: calculamos apenas na ESCRITA (create/update/preço de ingrediente)
 * e na LEITURA servimos os valores pré-calculados diretamente do banco.
 *
 * Cascata de sub-receitas: quando uma receita pai depende de uma sub-receita,
 * o recálculo propaga automaticamente para cima via recursão com visited Set.
 */

import { query, getConnection } from '../../db';
import { expandRecipeToIngredients } from './recipeComposition.service.js';

// ─── Cálculo Recursivo de Custo ───────────────────────────────────────────────

/**
 * Calcula o custo total de uma receita recursivamente (sub-receitas incluídas).
 * Esta é a lógica "pesada" — só deve ser chamada em contextos de escrita.
 */
export async function computeRecipeCost(
    recipeId: number,
    userId: number
): Promise<number> {
    const conn = await getConnection();
    try {
        const [rows] = await conn.execute<any[]>('SELECT yield_amount FROM recipes WHERE id = ? AND user_id = ?', [recipeId, userId]);
        const yieldAmount = Number(rows[0]?.yield_amount);
        if (!Number.isFinite(yieldAmount) || yieldAmount <= 0) throw new Error('Rendimento inválido.');
        const composition = await expandRecipeToIngredients(conn, recipeId, userId, yieldAmount);
        
        const ingredientsCost = composition.ingredients.reduce((sum, ing) => {
            return sum + (ing.quantity * ing.price_unit);
        }, 0);

        return ingredientsCost + composition.labor_cost + composition.overhead_cost;
    } catch (err) {
        console.error(`Erro ao calcular custo da receita ${recipeId}:`, err);
        throw err;
    } finally {
        conn.release();
    }
}

// ─── Cache: Calcular e Persistir ─────────────────────────────────────────────

/**
 * Recalcula o custo de UMA receita e salva no banco.
 * Após salvar, propaga o recálculo para as receitas-pai (sub-receita cascade).
 *
 * @param recipeId - ID da receita a recalcular
 * @param userId   - ID do dono da receita (necessário para segurança nas queries)
 * @param visited  - Set de IDs já processados (evita loops infinitos em cascata)
 */
export async function updateRecipeCostCache(
    recipeId: number,
    userId: number,
    visited = new Set<number>()
): Promise<void> {
    if (visited.has(recipeId)) return;
    visited.add(recipeId);

    // 1. Calcula o custo total com a lógica recursiva completa
    const totalCost = await computeRecipeCost(recipeId, userId);

    // 2. Busca o rendimento para calcular o custo unitário
    const [recipe]: any = await query(
        'SELECT yield_amount FROM recipes WHERE id = ? AND user_id = ?',
        [recipeId, userId]
    );
    if (!recipe) return;

    const unitCost = totalCost / (recipe.yield_amount || 1);

    // 3. Persiste o valor calculado — leitura futura será instantânea
    await query(
        'UPDATE recipes SET calculated_total_cost = ?, calculated_unit_cost = ? WHERE id = ?',
        [totalCost, unitCost, recipeId]
    );

    // 4. CASCADE: Propaga o recálculo para receitas-pai que usam esta como sub-receita
    //    Exemplo: Ingrediente X muda → Massa de Baunilha recalcula → Bolo de Festa recalcula
    const parentRecipes: any = await query(
        'SELECT DISTINCT ri.recipe_id FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE ri.sub_recipe_id = ? AND r.user_id = ?',
        [recipeId, userId]
    );

    for (const parent of parentRecipes) {
        await updateRecipeCostCache(parent.recipe_id, userId, visited);
    }
}

// ─── Trigger: Recálculo por Ingrediente ──────────────────────────────────────

/**
 * Chamado quando o preço de um ingrediente muda.
 * Encontra todas as receitas que usam esse ingrediente e recalcula seus custos
 * (incluindo cascata para receitas-pai).
 *
 * Deve ser chamado com .catch() para não bloquear o response ao cliente:
 *   recalculateAffectedRecipes(id, userId).catch(err => console.error(...));
 */
export async function recalculateAffectedRecipes(
    ingredientId: number,
    userId: number
): Promise<void> {
    const affectedRecipes: any = await query(
        'SELECT DISTINCT ri.recipe_id FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE ri.ingredient_id = ? AND r.user_id = ?',
        [ingredientId, userId]
    );

    // visited compartilhado para evitar recálculos duplicados quando múltiplas
    // receitas afetadas compartilham a mesma receita-pai
    const visited = new Set<number>();
    for (const row of affectedRecipes) {
        await updateRecipeCostCache(row.recipe_id, userId, visited);
    }
}
