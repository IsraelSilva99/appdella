import { Router } from 'express';
import { createMovement, getMovements, getLowStock, generateShoppingList } from '../controllers/stock.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.post('/movement', authenticateToken, createMovement);
router.get('/movements', authenticateToken, getMovements);
router.get('/low-stock', authenticateToken, getLowStock);

export default router;
