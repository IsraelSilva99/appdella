import { Router } from 'express';
import { getCategories, createCategory, getTransactions, createTransaction, updateTransaction, deleteTransaction, getSummary } from '../controllers/financial.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/categories', authenticateToken, getCategories);
router.post('/categories', authenticateToken, createCategory);
router.get('/transactions', authenticateToken, getTransactions);
router.post('/transactions', authenticateToken, createTransaction);
router.put('/transactions/:id', authenticateToken, updateTransaction);
router.delete('/transactions/:id', authenticateToken, deleteTransaction);
router.get('/summary', authenticateToken, getSummary);

export default router;
