import { Router } from 'express';
import { getDeliverySettings, updateDeliverySettings } from '../controllers/deliverySettings.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateToken, getDeliverySettings);
router.put('/', authenticateToken, updateDeliverySettings);

export default router;
