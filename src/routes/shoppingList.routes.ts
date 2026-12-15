import { Router } from 'express';
import { generateShoppingList } from '../controllers/stock.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/generate', authenticateToken, generateShoppingList);

export default router;
