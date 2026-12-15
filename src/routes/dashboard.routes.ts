import { Router } from 'express';
import { getStats, getUpcomingOrders } from '../controllers/dashboard.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/stats', authenticateToken, getStats);
router.get('/upcoming', authenticateToken, getUpcomingOrders);

export default router;
