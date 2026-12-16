import { Router } from 'express';
import { getOrders, getOrderById, createOrder, updateOrderStatus, refundOrder, deleteOrder } from '../controllers/orders.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateToken, getOrders);
router.get('/:id', authenticateToken, getOrderById);
router.post('/', authenticateToken, createOrder);
router.put('/:id/status', authenticateToken, updateOrderStatus);
router.post('/:id/refund', authenticateToken, refundOrder);
router.delete('/:id', authenticateToken, deleteOrder);

export default router;
