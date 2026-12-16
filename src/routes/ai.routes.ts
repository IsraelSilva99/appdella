import { Router } from 'express';
import { processAIChat, resetAIChat } from '../controllers/ai.controller';
import { authenticateToken } from '../middlewares/auth.middleware';
import rateLimit from 'express-rate-limit';
import pool from '../../db';
import type { RowDataPacket } from 'mysql2';
import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { getSubscriptionState } from '../utils/subscription';

const router = Router();

// Rate limit dedicado: 40 req/10min por usuário (evitar abuso)
const aiRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 40,
    keyGenerator: (req: any) => `ai:${req.user?.id || req.ip}`,
    message: { error: 'Rate limit excedido para IA. Aguarde alguns minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
});

// Middleware que rejeita usuários free
const requirePro = async (req: AuthRequest, res: Response, next: () => void): Promise<void> => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const [rows] = await pool.query(
            'SELECT is_pro, pro_expires_at FROM users WHERE id = ?',
            [userId]
        ) as RowDataPacket[];
        const user = (rows as any[])[0];
        const sub = getSubscriptionState(user);
        if (!sub.isActive) {
            res.status(403).json({
                code: 'PRO_REQUIRED',
                error: 'Recurso exclusivo Pro',
                message: 'O Chef IA é exclusivo para assinantes Pro. Faça o upgrade no seu perfil!'
            });
            return;
        }
        next();
    } catch {
        res.status(500).json({ error: 'Erro ao verificar plano' });
    }
};

router.post('/chat', authenticateToken, requirePro as any, aiRateLimit, processAIChat);
router.post('/reset', authenticateToken, requirePro as any, resetAIChat);

export default router;
