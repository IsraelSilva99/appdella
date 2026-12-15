import { Router } from 'express';
import { getStoreSettingsPublic, getStoreSettings, updateStoreSettings, updateMercadoPagoSettings, disableTelegramNotifications } from '../controllers/storeSettings.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/:userSlug', getStoreSettingsPublic); // Public route
// The following routes must be defined afterwards so they don't clash, but actually /:userSlug clashes with the root if not careful
// Oh, but this will be mounted at /api/store-settings, so GET /api/store-settings could clash with GET /api/store-settings/:userSlug.
// We should structure it so `/` has higher priority.
router.get('/', authenticateToken, getStoreSettings);
router.put('/', authenticateToken, updateStoreSettings);
router.put('/mercadopago', authenticateToken, updateMercadoPagoSettings);
router.put('/telegram/disable', authenticateToken, disableTelegramNotifications);

export default router;
