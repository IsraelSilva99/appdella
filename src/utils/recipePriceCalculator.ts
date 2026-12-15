import { query } from '../../db';
import { computeRecipeCost } from '../services/recipeCost.service';
import { technicalPrice } from './technicalPrice';

export async function getRecipeFinancials(recipeId: number, userId: number) {
    const recipes = await query('SELECT * FROM recipes WHERE id = ? AND user_id = ?', [recipeId, userId]) as any[];
    if (!recipes.length) return null;
    const recipe = recipes[0];
    const batchCost = await computeRecipeCost(recipeId, userId);
    const unitCost = batchCost / Number(recipe.yield_amount);
    return { unitCost, technicalPrice: technicalPrice(unitCost, Number(recipe.profit_margin_percent || 0), Number(recipe.tax_percentage || 0)) };
}
