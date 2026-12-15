import { Router } from 'express';
import { getMenuBySlug } from '../controllers/menus.controller';

const router = Router();

router.get('/:userSlug', getMenuBySlug);

export default router;
