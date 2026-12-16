import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';
import { query } from '../../db';
import { getSubscriptionState } from '../utils/subscription';

export async function requirePro(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const users = await query('SELECT is_pro, pro_expires_at FROM users WHERE id = ?', [req.user.id]) as any[];
    if (!getSubscriptionState(users[0]).isActive) {
      res.status(403).json({
        code: 'PRO_REQUIRED',
        error: 'Cardápio Digital disponível no Plano Pro.'
      });
      return;
    }
    next();
  } catch (err) { next(err); }
}
