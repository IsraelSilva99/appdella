import { Request, Response } from 'express';
import { telegramService } from '../services/telegram.service.js';
import pool from '../../db';
import crypto from 'crypto';
import type { RowDataPacket } from 'mysql2';

export const registerInfluencer = async (req: Request, res: Response) => {
    try {
        const { userId, referralCode, commissionRate, pixKey } = req.body;

        // Verificar se já existe
        const [existing] = await pool.query('SELECT id FROM influencers WHERE referral_code = ?', [referralCode]) as any[];
        if (existing.length > 0) {
            return res.status(400).json({ error: 'Código de indicação já está em uso.' });
        }

        await pool.query(
            'INSERT INTO influencers (user_id, referral_code, commission_rate, pix_key) VALUES (?, ?, ?, ?)',
            [userId, referralCode, commissionRate || 30.00, pixKey || '']
        );

        res.status(201).json({ message: 'Influenciador registrado com sucesso!' });
    } catch (error) {
        console.error('Erro ao registrar influenciador:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
};

export const listInfluencers = async (req: Request, res: Response) => {
    try {
        const [influencers] = await pool.query(`
      SELECT i.*, 
             (SELECT COALESCE(SUM(commission_value), 0) FROM sales_commissions WHERE influencer_id = i.id AND status != 'cancelled') as total_earned, 
             (SELECT COALESCE(SUM(commission_value), 0) FROM sales_commissions WHERE influencer_id = i.id AND status = 'available') as unpaid_earned, 
             u.name as user_name, u.email as user_email 
      FROM influencers i 
      JOIN users u ON i.user_id = u.id
    `) as any[];
        res.json(influencers);
    } catch (error) {
        res.status(500).json({ error: 'Erro ao listar influenciadores' });
    }
};

export const listCommissions = async (req: Request, res: Response) => {
    try {
        const [commissions] = await pool.query(`
      SELECT sc.*, i.referral_code, u.name as buyer_name 
      FROM sales_commissions sc 
      JOIN influencers i ON sc.influencer_id = i.id
      LEFT JOIN users u ON sc.buyer_id = u.id
      ORDER BY sc.created_at DESC
    `) as any[];
        res.json(commissions);
    } catch (error) {
        res.status(500).json({ error: 'Erro ao listar comissões' });
    }
};

export const payCommission = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        await pool.query('UPDATE sales_commissions SET status = ? WHERE id = ?', ['paid', id]);
        res.json({ message: 'Comissão marcada como paga!' });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao pagar comissão' });
    }
};

export const generatePinManually = async (req: Request, res: Response) => {
    try {
        const { planType, buyerEmail } = req.body;
        const pin = crypto.randomBytes(4).toString('hex').toUpperCase();

        await pool.query(
            'INSERT INTO license_pins (pin, plan_type, buyer_email, status) VALUES (?, ?, ?, ?)',
            [pin, planType || 'monthly', buyerEmail || 'Manual', 'active']
        );

        res.json({ pin, message: 'PIN gerado com sucesso!' });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao gerar PIN' });
    }
};

export const getAdminStats = async (req: Request, res: Response) => {
    try {
        const [totalSales] = await pool.query('SELECT SUM(sale_value) as total FROM sales_commissions WHERE status != \'cancelled\'') as any[];
        const [totalCommissions] = await pool.query('SELECT SUM(commission_value) as total FROM sales_commissions WHERE status != \'cancelled\'') as any[];
                const [activeUsers] = await pool.query(`
                        SELECT COUNT(*) as count
                        FROM users
                        WHERE is_pro = TRUE
                            AND (pro_expires_at IS NULL OR pro_expires_at > NOW())
                `) as any[];
        const [influencersCount] = await pool.query('SELECT COUNT(*) as count FROM influencers') as any[];

        res.json({
            totalSales: totalSales[0].total || 0,
            totalCommissions: totalCommissions[0].total || 0,
            activeUsers: activeUsers[0].count || 0,
            influencersCount: influencersCount[0].count || 0
        });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao buscar estatísticas' });
    }
};


export const listUsers = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        let limit = parseInt(req.query.limit as string) || 50;
        
        // Capping limit to prevent abuse
        if (limit > 100) limit = 100;

        const offset = (page - 1) * limit;
        const search = req.query.search ? `%${req.query.search}%` : null;

        let queryStr = 'SELECT id, name, email, is_pro, pro_expires_at, is_verified, created_at, is_active FROM users';
        let countQueryStr = 'SELECT COUNT(*) as total FROM users';
        const params: any[] = [];

        if (search) {
            queryStr += ' WHERE name LIKE ? OR email LIKE ?';
            countQueryStr += ' WHERE name LIKE ? OR email LIKE ?';
            params.push(search, search);
        }

        queryStr += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
        
        const [users] = await pool.query(queryStr, [...params, limit, offset]) as any[];
        const [countResult] = await pool.query(countQueryStr, params) as any[];

        res.json({
            users,
            total: countResult[0].total,
            page,
            totalPages: Math.ceil(countResult[0].total / limit)
        });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao listar usuários' });
    }
};

export const toggleUserStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({ error: 'ID de usuário inválido' });
            return;
        }

        // Prevent self-deactivation
        if (id === (req as any).user.id) {
            res.status(403).json({ error: 'Você não pode desativar sua própria conta.' });
            return;
        }

        const { is_active } = req.body;
        await pool.query('UPDATE users SET is_active = ? WHERE id = ?', [is_active ? 1 : 0, id]);
        res.json({ message: `Usuário ${is_active ? 'ativado' : 'desativado'} com sucesso` });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao atualizar status do usuário' });
    }
};

export const grantProAccess = async (req: Request, res: Response): Promise<void> => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id) || id <= 0) {
            res.status(400).json({ error: 'ID de usuário inválido' });
            return;
        }

        const days = parseInt(req.body.days);
        
        if (isNaN(days) || days <= 0 || days > 3650) {
             res.status(400).json({ error: 'Quantidade de dias inválida (máximo 3650 dias)' });
             return;
        }
        
        // Se já for PRO, adiciona os dias a partir do vencimento. Se não, a partir de hoje.
        await pool.query(`
            UPDATE users 
            SET is_pro = 1, 
                pro_expires_at = DATE_ADD(GREATEST(COALESCE(pro_expires_at, CURDATE()), CURDATE()), INTERVAL ? DAY)
            WHERE id = ?
        `, [days, id]);
        
        res.json({ message: 'Acesso PRO concedido com sucesso!' });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao conceder acesso PRO' });
    }
};


export const getTelegramConfig = async (req: Request, res: Response): Promise<void> => {
    try {
        const [rows] = await pool.execute<RowDataPacket[]>(
            "SELECT setting_value FROM system_settings WHERE setting_key = 'telegram_bot_token'"
        );

        const rawToken = rows.length > 0 ? String(rows[0].setting_value || '') : '';
        const hasConfiguredToken = rawToken.length > 0;
        const tokenMasked = hasConfiguredToken
            ? `${'*'.repeat(Math.max(0, rawToken.length - 4))}${rawToken.slice(-4)}`
            : '';

        res.json({
            // Nunca retornar o token completo para o frontend
            token: '',
            tokenMasked,
            hasConfiguredToken,
            status: telegramService.getStatus()
        });
    } catch (error) {
        console.error('Get Telegram config error:', error);
        res.status(500).json({ error: 'Failed to fetch Telegram config' });
    }
};

export const updateTelegramConfig = async (req: Request, res: Response): Promise<void> => {
    try {
        const { token } = req.body;
        const cleanedToken = typeof token === 'string' ? token.trim() : '';

        if (!cleanedToken) {
            res.status(400).json({ error: 'Token do Telegram é obrigatório.' });
            return;
        }

        await pool.execute(
            "INSERT INTO system_settings (setting_key, setting_value) VALUES ('telegram_bot_token', ?) ON DUPLICATE KEY UPDATE setting_value = ?",
            [cleanedToken, cleanedToken]
        );

        // Atualizar o serviço em tempo real
        await telegramService.updateToken(cleanedToken);

        res.json({ success: true });
    } catch (error) {
        console.error('Update Telegram config error:', error);
        res.status(500).json({ error: 'Failed to update Telegram config' });
    }
};
