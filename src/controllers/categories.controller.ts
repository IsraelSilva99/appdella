import { Response } from 'express';
import { query } from '../../db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getCategories = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { type } = req.query;
        let sql = 'SELECT * FROM categories WHERE user_id = ?';
        const params: any[] = [req.user.id];

        if (type === 'product' || type === 'stock') {
            sql += ' AND type = ?';
            params.push(type);
        }

        const categories = await query(sql, params);
        res.json(categories);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch categories' });
    }
};

export const createCategory = async (req: AuthRequest, res: Response): Promise<void> => {
    const { name, color, type } = req.body;
    const categoryType = type === 'stock' ? 'stock' : 'product';
    try {
        const result = await query('INSERT INTO categories (user_id, type, name, color) VALUES (?, ?, ?, ?)',
            [req.user.id, categoryType, name, color]) as ResultSetHeader;
        res.json({ id: result.insertId, name, color, type: categoryType });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create category' });
    }
};

export const updateCategory = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { name, color, type } = req.body;
    const categoryType = type === 'stock' ? 'stock' : 'product';
    try {
        await query('UPDATE categories SET name = ?, color = ?, type = ? WHERE id = ? AND user_id = ?',
            [name, color, categoryType, id, req.user.id]);
        res.json({ id, name, color, type: categoryType });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update category' });
    }
};

export const deleteCategory = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    try {
        await query('DELETE FROM categories WHERE id = ? AND user_id = ?', [id, req.user.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete category' });
    }
};
