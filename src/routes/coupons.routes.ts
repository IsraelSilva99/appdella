import { Router } from 'express';
import { getCoupons, createCoupon, updateCoupon, deleteCoupon, validateCoupon } from '../controllers/coupons.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.post('/validate', validateCoupon); // Public
router.get('/', authenticateToken, getCoupons);
router.post('/', authenticateToken, createCoupon);
router.put('/:id', authenticateToken, updateCoupon);
router.delete('/:id', authenticateToken, deleteCoupon);

export default router;
