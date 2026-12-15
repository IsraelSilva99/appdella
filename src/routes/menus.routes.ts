import { requirePro } from '../middlewares/subscription.middleware';
import { Router } from 'express';
import { getMenus, createMenu, deleteMenu } from '../controllers/menus.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateToken, getMenus);
router.post('/', authenticateToken, requirePro, createMenu);
router.delete('/:id', authenticateToken, deleteMenu);

export default router;
