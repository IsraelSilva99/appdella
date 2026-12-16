import { Router } from 'express';
import { getClients, createClient, updateClient, archiveClient, deleteClient } from '../controllers/clients.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateToken, getClients);
router.post('/', authenticateToken, createClient);
router.put('/:id', authenticateToken, updateClient);
router.patch('/:id/archive', authenticateToken, archiveClient);
router.delete('/:id', authenticateToken, deleteClient);

export default router;
