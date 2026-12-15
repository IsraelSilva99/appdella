import { Request, Response } from 'express';
import pool from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getCoupons = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;
        const [coupons] = await pool.execute<RowDataPacket[]>(
            'SELECT * FROM coupons WHERE user_id = ? ORDER BY created_at DESC',
            [userId]
        );
        res.json(coupons);
    } catch (error) {
        console.error('Get coupons error:', error);
        res.status(500).json({ error: 'Failed to fetch coupons' });
    }
};

export const createCoupon = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;
        const {
            code, discount_type, discount_value, min_order_value,
            max_uses, valid_from, valid_until, is_active
        } = req.body;

        if (!code || !code.trim()) {
            res.status(400).json({ error: 'Código do cupom é obrigatório' });
            return;
        }

        if (!discount_type || !['percentage', 'fixed'].includes(discount_type)) {
            res.status(400).json({ error: 'Tipo de desconto inválido' });
            return;
        }

        if (!discount_value || discount_value <= 0) {
            res.status(400).json({ error: 'Valor do desconto deve ser maior que zero' });
            return;
        }

        if (discount_type === 'percentage' && discount_value > 100) {
            res.status(400).json({ error: 'Desconto percentual não pode ser maior que 100%' });
            return;
        }

        const [existing] = await pool.execute<RowDataPacket[]>(
            'SELECT id FROM coupons WHERE user_id = ? AND code = ?',
            [userId, code.toUpperCase().trim()]
        );

        if (existing.length > 0) {
            res.status(400).json({ error: 'Este código de cupom já existe' });
            return;
        }

        await pool.execute(
            `INSERT INTO coupons (
        user_id, code, discount_type, discount_value, min_order_value,
        max_uses, valid_from, valid_until, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userId, code.toUpperCase().trim(), discount_type, discount_value,
                min_order_value || 0, max_uses || null, valid_from || null,
                valid_until || null, is_active !== false
            ]
        );

        res.json({ success: true });
    } catch (error: any) {
        console.error('Create coupon error:', error);
        res.status(500).json({ error: 'Failed to create coupon', details: error.message });
    }
};

export const updateCoupon = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;
        const couponId = req.params.id;
        const {
            code, discount_type, discount_value, min_order_value,
            max_uses, valid_from, valid_until, is_active
        } = req.body;

        const [existing] = await pool.execute<RowDataPacket[]>(
            'SELECT id FROM coupons WHERE user_id = ? AND code = ? AND id != ?',
            [userId, code.toUpperCase(), couponId]
        );

        if (existing.length > 0) {
            res.status(400).json({ error: 'Este código de cupom já existe' });
            return;
        }

        await pool.execute(
            `UPDATE coupons SET
        code = ?, discount_type = ?, discount_value = ?, min_order_value = ?,
        max_uses = ?, valid_from = ?, valid_until = ?, is_active = ?
      WHERE id = ? AND user_id = ?`,
            [
                code.toUpperCase(), discount_type, discount_value, min_order_value || 0,
                max_uses || null, valid_from || null, valid_until || null, is_active !== false,
                couponId, userId
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Update coupon error:', error);
        res.status(500).json({ error: 'Failed to update coupon' });
    }
};

export const deleteCoupon = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;
        const couponId = req.params.id;

        await pool.execute(
            'DELETE FROM coupons WHERE id = ? AND user_id = ?',
            [couponId, userId]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Delete coupon error:', error);
        res.status(500).json({ error: 'Failed to delete coupon' });
    }
};

export const validateCoupon = async (req: Request, res: Response): Promise<void> => {
    try {
        const { code, user_id, order_value } = req.body;

        if (!code || !user_id) {
            res.status(400).json({ error: 'Código e user_id são obrigatórios' });
            return;
        }

        const [coupons] = await pool.execute<RowDataPacket[]>(
            `SELECT * FROM coupons 
       WHERE user_id = ? AND code = ? AND is_active = TRUE`,
            [user_id, code.toUpperCase()]
        );

        if (coupons.length === 0) {
            res.status(404).json({ error: 'Cupom inválido ou expirado' });
            return;
        }

        const coupon = coupons[0];
        const now = new Date();

        if (coupon.valid_from && new Date(coupon.valid_from) > now) {
            res.status(400).json({ error: 'Este cupom ainda não está válido' });
            return;
        }

        if (coupon.valid_until && new Date(coupon.valid_until) < now) {
            res.status(400).json({ error: 'Este cupom expirou' });
            return;
        }

        if (order_value < coupon.min_order_value) {
            res.status(400).json({
                error: `Valor mínimo do pedido: R$ ${Number(coupon.min_order_value).toFixed(2)}`
            });
            return;
        }

        if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
            res.status(400).json({ error: 'Este cupom atingiu o limite de usos' });
            return;
        }

        let discount = 0;
        if (coupon.discount_type === 'percentage') {
            discount = (order_value * coupon.discount_value) / 100;
        } else {
            discount = Number(coupon.discount_value);
        }

        res.json({
            valid: true,
            discount,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            code: coupon.code
        });
    } catch (error) {
        console.error('Validate coupon error:', error);
        res.status(500).json({ error: 'Failed to validate coupon' });
    }
};
