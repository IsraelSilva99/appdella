import { Router } from 'express';
import { getRecipes, getRecipeById, createRecipe, updateRecipe, deleteRecipe, updateAvailability } from '../controllers/recipes.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateToken, getRecipes);
router.get('/:id', authenticateToken, getRecipeById);
router.post('/', authenticateToken, createRecipe);
router.put('/:id', authenticateToken, updateRecipe);
router.delete('/:id', authenticateToken, deleteRecipe);
router.put('/:id/availability', authenticateToken, updateAvailability);

export default router;
