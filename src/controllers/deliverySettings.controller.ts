import { Request, Response } from 'express';
import { validateDeliverySettings } from '../utils/settingsValidation';
import pool from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getDeliverySettingsPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const { userSlug } = req.params;

        const [users] = await pool.execute<RowDataPacket[]>('SELECT id FROM users WHERE slug = ?', [userSlug]);
        let userId: number | null = users.length > 0 ? users[0].id : null;

        if (!userId) {
            const [menus] = await pool.execute<RowDataPacket[]>('SELECT user_id FROM menus WHERE slug = ? AND is_active = 1 LIMIT 1', [userSlug]);
            if (menus.length > 0) userId = menus[0].user_id;
        }

        if (!userId) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const [settings] = await pool.execute<RowDataPacket[]>('SELECT enable_delivery, enable_pickup, delivery_fee, free_delivery_above, min_order_value, pickup_instructions, delivery_instructions FROM delivery_settings WHERE user_id = ?', [userId]);

        if (settings.length === 0) {
            res.json({ enable_delivery: false, enable_pickup: true, delivery_fee: 0, free_delivery_above: 0, min_order_value: 0 });
            return;
        }

        res.json(settings[0]);
    } catch (error) {
        console.error('Get delivery settings error:', error);
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
};

export const getDeliverySettings = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;

        const [settings] = await pool.execute<RowDataPacket[]>(
            'SELECT * FROM delivery_settings WHERE user_id = ?',
            [userId]
        );

        if (settings.length === 0) {
            await pool.execute(
                `INSERT INTO delivery_settings (user_id) VALUES (?)`,
                [userId]
            );

            const [newSettings] = await pool.execute<RowDataPacket[]>(
                'SELECT * FROM delivery_settings WHERE user_id = ?',
                [userId]
            );

            res.json(newSettings[0]);
            return;
        }

        res.json(settings[0]);
    } catch (error) {
        console.error('Get delivery settings error:', error);
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
};

export const updateDeliverySettings = async (req: AuthRequest, res: Response): Promise<void> => {
    const validationError = validateDeliverySettings(req.body);
    if (validationError) { res.status(400).json({ error: validationError }); return; }
    try {
        const userId = req.user.id;
        const {
            enable_delivery, enable_pickup, delivery_fee, free_delivery_above,
            min_order_value, pickup_instructions, delivery_instructions
        } = req.body;

        await pool.execute(
            `UPDATE delivery_settings SET
        enable_delivery = ?, enable_pickup = ?, delivery_fee = ?,
        free_delivery_above = ?, min_order_value = ?, pickup_instructions = ?,
        delivery_instructions = ?
      WHERE user_id = ?`,
            [
                enable_delivery, enable_pickup, delivery_fee, free_delivery_above,
                min_order_value, pickup_instructions || null, delivery_instructions || null, userId
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Update delivery settings error:', error);
        res.status(500).json({ error: 'Failed to update settings' });
    }
};
