import express from 'express';
import {
    registerInfluencer,
    listInfluencers,
    listCommissions,
    payCommission,
    generatePinManually,
    getAdminStats,
    listUsers,
    toggleUserStatus,
    grantProAccess,
    getTelegramConfig,
    updateTelegramConfig
} from '../controllers/admin.controller';
import { authenticateToken } from '../middlewares/auth.middleware';
import pool from '../../db';

const router = express.Router();

// Middleware para verificar se é Admin
const isAdmin = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
        const userId = (req as any).user.id;
        const [users] = await pool.query('SELECT is_admin FROM users WHERE id = ?', [userId]) as any[];
        if (users.length > 0 && users[0].is_admin) {
            next();
        } else {
            res.status(403).json({ error: 'Acesso negado. Apenas administradores podem acessar esta área.' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Erro ao verificar privilégios' });
    }
};

router.post('/influencer', authenticateToken, isAdmin, registerInfluencer);
router.get('/influencers', authenticateToken, isAdmin, listInfluencers);
router.get('/commissions', authenticateToken, isAdmin, listCommissions);
router.put('/commissions/:id/pay', authenticateToken, isAdmin, payCommission);
router.post('/pins/generate', authenticateToken, isAdmin, generatePinManually);
router.get('/stats', authenticateToken, isAdmin, getAdminStats);
router.get('/users', authenticateToken, isAdmin, listUsers);
router.put('/users/:id/status', authenticateToken, isAdmin, toggleUserStatus);
router.put('/users/:id/pro', authenticateToken, isAdmin, grantProAccess);
router.get('/telegram/config', authenticateToken, isAdmin, getTelegramConfig);
router.put('/telegram/config', authenticateToken, isAdmin, updateTelegramConfig);

export default router;
