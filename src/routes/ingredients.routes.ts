import { Router } from 'express';
import { getIngredients, createIngredient, updateIngredient, deleteIngredient } from '../controllers/ingredients.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateToken, getIngredients);
router.post('/', authenticateToken, createIngredient);
router.put('/:id', authenticateToken, updateIngredient);
router.delete('/:id', authenticateToken, deleteIngredient);

export default router;
