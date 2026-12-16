import { Response } from 'express';
import { validateClient } from '../utils/validation';

export const normalizeClient = (data: any): Record<string, any> => ({
  name: typeof data?.name === 'string' ? data.name.trim() : data?.name,
  ...Object.fromEntries(['phone', 'email', 'address'].map(key => [key, typeof data?.[key] === 'string' ? (key === 'email' ? data[key].trim().toLowerCase() : data[key].trim()) || null : data?.[key] ?? null]))
});
import { query } from '../../db';
import type { ResultSetHeader } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getClients = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const clients = await query(`
            SELECT 
                c.*,
                COUNT(o.id) as order_count,
                MAX(o.delivery_date) as last_order_date,
                COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total_amount ELSE 0 END), 0) as total_spent
            FROM clients c
            LEFT JOIN orders o ON o.client_id = c.id AND o.user_id = c.user_id
            WHERE c.user_id = ?
            GROUP BY c.id
            ORDER BY c.name ASC
        `, [req.user.id]);
        res.json(clients);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch clients' });
    }
};

export const createClient = async (req: AuthRequest, res: Response): Promise<void> => {
    const normalized = normalizeClient(req.body);
    const errors = validateClient(normalized);
    if (errors.length) { res.status(400).json({ errors }); return; }
    const { name, phone, email, address } = normalized;
    try {
        const result = await query(
            'INSERT INTO clients (user_id, name, phone, email, address) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, name, phone, email, address]
        ) as ResultSetHeader;
        res.json({ id: result.insertId, ...normalized });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create client' });
    }
};

export const updateClient = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const normalized = normalizeClient(req.body);
    const errors = validateClient(normalized);
    if (errors.length) { res.status(400).json({ errors }); return; }
    const { name, phone, email, address } = normalized;
    try {
        const result = await query(
            'UPDATE clients SET name = ?, phone = ?, email = ?, address = ? WHERE id = ? AND user_id = ?',
            [name, phone, email, address, id, req.user.id]
        ) as ResultSetHeader;
        if (result.affectedRows === 0) { res.status(404).json({ error: 'Cliente não encontrado.' }); return; }
        res.json({ id, ...normalized });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update client' });
    }
};

export const deleteClient = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    try {
        const result = await query('DELETE FROM clients WHERE id = ? AND user_id = ?', [id, req.user.id]) as ResultSetHeader;
        if (!result || result.affectedRows === 0) {
            res.status(404).json({ error: 'Cliente não encontrado ou já foi excluído.' });
            return;
        }
        res.json({ success: true, deletedId: Number(id) });
    } catch (err) {
        console.error('[DELETE CLIENT ERROR]', err);
        res.status(500).json({ error: 'Erro ao excluir cliente.' });
    }
};
