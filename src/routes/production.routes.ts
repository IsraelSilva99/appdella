import { Router } from 'express';
import { getBatches, createBatch, updateBatch, deleteBatch } from '../controllers/production.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/batches', authenticateToken, getBatches);
router.post('/batches', authenticateToken, createBatch);
router.put('/batches/:id', authenticateToken, updateBatch);
router.delete('/batches/:id', authenticateToken, deleteBatch);

export default router;
