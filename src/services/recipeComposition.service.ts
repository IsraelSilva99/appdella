import { RowDataPacket } from 'mysql2';
import { convertUnit, normalizeUnit } from '../utils/unitConverter';
import { BusinessError } from '../utils/checkoutRules';

export interface ResolvedIngredient {
    ingredient_id: number;
    quantity: number;
    price_unit: number;
    unit: string;
}

export interface RecipeComposition {
    ingredients: ResolvedIngredient[];
    labor_cost: number;
    overhead_cost: number;
}

/**
 * Expande uma receita recursivamente para retornar apenas os ingredientes físicos base.
 * @param conn - Conexão com o banco (suporta transações)
 * @param recipeId - ID da Receita
 * @param userId - ID do usuário (Tenant ID)
 * @param multiplier - Quantidade desejada da receita pai
 * @param visited - Prevenção de loop infinito
 */
export async function expandRecipeToIngredients(
    conn: any,
    recipeId: number,
    userId: number,
    multiplier: number = 1,
    visited = new Set<number>()
): Promise<RecipeComposition> {
    if (visited.has(recipeId)) {
        throw new Error(`Referência circular detectada na receita ID ${recipeId}`);
    }
    visited.add(recipeId);

    const [recipes] = await conn.execute(
        'SELECT yield_amount, labor_time_minutes, labor_cost_per_hour, overhead_percentage FROM recipes WHERE id = ? AND user_id = ?',
        [recipeId, userId]
    ) as RowDataPacket[][];

    if (recipes.length === 0) {
        throw new Error(`Receita ${recipeId} não encontrada ou sem permissão.`);
    }

    const recipeYield = Number(recipes[0].yield_amount);
    if (isNaN(recipeYield) || recipeYield <= 0) {
        throw new Error(`Receita ${recipeId} possui rendimento inválido.`);
    }

    // A proporção (ratio) determina a fração da receita que estamos fazendo.
    // Ex: Pedido de 2 unidades, e a receita rende 1 unidade -> ratio = 2.
    const ratio = multiplier / recipeYield;

    const [components] = await conn.execute(
        'SELECT ingredient_id, sub_recipe_id, quantity, unit FROM recipe_ingredients WHERE recipe_id = ?',
        [recipeId]
    ) as RowDataPacket[][];

    const resolved: ResolvedIngredient[] = [];
    let accumulatedLabor = 0;
    let accumulatedOverhead = 0;

    for (const comp of components) {
        const compQuantity = Number(comp.quantity);
        if (isNaN(compQuantity) || compQuantity <= 0) {
            throw new Error(`Componente da receita ${recipeId} possui quantidade inválida.`);
        }

        const requiredQuantity = compQuantity * ratio;

        if (comp.ingredient_id) {
            // Validar ownership e pegar detalhes do ingrediente
            const [ings] = await conn.execute(
                'SELECT id, name, price_unit, unit FROM ingredients WHERE id = ? AND user_id = ?',
                [comp.ingredient_id, userId]
            ) as RowDataPacket[][];

            if (ings.length === 0) {
                throw new Error(`Ingrediente ${comp.ingredient_id} não encontrado ou sem permissão.`);
            }

            const ingName = ings[0].name || `#${comp.ingredient_id}`;
            const ingBaseUnit = normalizeUnit(ings[0].unit);
            const compUnit = normalizeUnit(comp.unit) || ingBaseUnit;

            if (!ingBaseUnit || !compUnit) {
                throw new BusinessError(`Unidade inválida para o ingrediente "${ingName}" (receita: "${comp.unit ?? 'vazia'}", estoque: "${ings[0].unit ?? 'vazia'}"). Corrija a unidade antes de concluir.`, 422);
            }

            const normalizedQty = convertUnit(requiredQuantity, compUnit, ingBaseUnit);
            if (normalizedQty === null || !Number.isFinite(normalizedQty)) {
                throw new BusinessError(`Unidades incompatíveis para o ingrediente "${ingName}": a receita usa "${compUnit}" e o estoque usa "${ingBaseUnit}".`, 422);
            }

            resolved.push({
                ingredient_id: comp.ingredient_id,
                quantity: normalizedQty,
                price_unit: Number(ings[0].price_unit) || 0,
                unit: ingBaseUnit
            });
        } else if (comp.sub_recipe_id) {
            const subResolved = await expandRecipeToIngredients(
                conn,
                comp.sub_recipe_id,
                userId,
                requiredQuantity,
                new Set(visited)
            );
            resolved.push(...subResolved.ingredients);
            accumulatedLabor += subResolved.labor_cost;
            accumulatedOverhead += subResolved.overhead_cost;
        }
    }

    // Merge duplicates
    const merged = resolved.reduce((acc, curr) => {
        const existing = acc.find(i => i.ingredient_id === curr.ingredient_id);
        if (existing) {
            existing.quantity += curr.quantity;
        } else {
            acc.push({ ...curr });
        }
        return acc;
    }, [] as ResolvedIngredient[]);

    // Custo de mão de obra e overhead da receita atual (proporcional ao ratio)
    const baseLaborCost = (Number(recipes[0].labor_time_minutes) / 60) * Number(recipes[0].labor_cost_per_hour);
    const currentLaborCost = (isNaN(baseLaborCost) ? 0 : baseLaborCost) * ratio;
    
    // O overhead geralmente é calculado sobre (ingredientes + labor).
    // Para simplificar e manter a lógica consistente:
    const baseIngredientsCost = merged.reduce((sum, ing) => sum + (ing.quantity * ing.price_unit), 0);
    const totalIngredientsCost = baseIngredientsCost; // Já reflete o multiplier total
    const currentOverheadCost = (totalIngredientsCost + accumulatedLabor + accumulatedOverhead + currentLaborCost) * (Number(recipes[0].overhead_percentage) / 100);

    return {
        ingredients: merged,
        labor_cost: accumulatedLabor + currentLaborCost,
        overhead_cost: accumulatedOverhead + (isNaN(currentOverheadCost) ? 0 : currentOverheadCost)
    };
}
