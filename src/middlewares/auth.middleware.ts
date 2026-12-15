import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { consumeSseToken } from '../utils/sseAuth';
import pool from '../../db';
import type { RowDataPacket } from 'mysql2';

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
}

export interface TokenPayload {
    id: number;
    email?: string;
    [key: string]: any;
}

export interface AuthRequest extends Request {
    user?: TokenPayload;
}

const verifyUserActive = async (userId: number): Promise<boolean> => {
    try {
        const [users] = await pool.query('SELECT is_active FROM users WHERE id = ?', [userId]) as RowDataPacket[];
        return !!users[0] && users[0].is_active !== 0;
    } catch (err) {
        console.error('Error checking user status:', err);
        return false;
    }
};

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers['authorization'];
    const sseToken = req.query.sse_token as string | undefined;

    // Fluxo preferencial para SSE: token efêmero de uso único
    if (sseToken) {
        const userId = consumeSseToken(sseToken);
        if (!userId) {
            res.status(401).json({ error: 'Token SSE inválido ou expirado.' });
            return;
        }
        
        const isActive = await verifyUserActive(userId);
        if (!isActive) {
            res.status(403).json({ error: 'Sua conta foi desativada.' });
            return;
        }

        req.user = { id: userId };
        next();
        return;
    }

    // JWT via header Authorization apenas (removido query.token por segurança)
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        res.status(401).json({ error: 'Acesso negado. Token não fornecido.' });
        return;
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
        
        // Block phantom sessions for deactivated users
        const isActive = await verifyUserActive(decoded.id);
        if (!isActive) {
            res.status(403).json({ error: 'Sua conta foi desativada.' });
            return;
        }
        
        req.user = decoded;
        next();
    } catch (err: any) {
        console.warn(`[AUTH] Token error from IP ${req.ip}:`, err.message);
        res.status(401).json({ error: 'Token inválido ou expirado.' });
    }
};
