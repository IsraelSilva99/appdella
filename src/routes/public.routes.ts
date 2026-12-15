import { Router } from 'express';
import { getMenuBySlug, getPublicMenuOld, getLinktree } from '../controllers/menus.controller';
import { getDeliverySettingsPublic } from '../controllers/deliverySettings.controller';
import { orderLimiter } from '../middlewares/rateLimit.middleware';

const router = Router();

router.get('/menus/:slug', getPublicMenuOld);
router.get('/linktree/:slug', getLinktree);
router.get('/delivery-settings/:userSlug', getDeliverySettingsPublic);
export default router;
