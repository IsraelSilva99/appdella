import { Router } from 'express';
import { updateOnlinePaymentStatus, retryOnlinePayment, createOnlineOrder, listOnlineOrders, trackOnlineOrder, getPendingCount, getOnlineOrderDetail, updateOnlineOrderStatus } from '../controllers/onlineOrders.controller';
import { authenticateToken } from '../middlewares/auth.middleware';
import { orderLimiter } from '../middlewares/rateLimit.middleware';

const router = Router();

router.post('/', orderLimiter, createOnlineOrder); // Public
router.post('/track/:orderNumber/payment', orderLimiter, retryOnlinePayment);
router.get('/track/:orderNumber', trackOnlineOrder); // Public
router.get('/', authenticateToken, listOnlineOrders);
router.get('/pending-count', authenticateToken, getPendingCount);
router.get('/:id', authenticateToken, getOnlineOrderDetail);
router.put('/:id/status', authenticateToken, updateOnlineOrderStatus);

router.put('/:id/payment-status', authenticateToken, updateOnlinePaymentStatus);

export default router;
