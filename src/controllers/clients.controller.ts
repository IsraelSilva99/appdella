import { Response } from 'express';
import { validateClient } from '../utils/validation';

export const normalizeClient = (data: any): Record<string, any> => {
  const rawPhone = typeof data?.phone === 'string' ? data.phone.trim() : data?.phone ?? null;
  let normalizedPhone = rawPhone || null;
  if (typeof normalizedPhone === 'string') {
    const digits = normalizedPhone.replace(/\D/g, '');
    if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
      normalizedPhone = digits.slice(2);
    }
  }
  return {
    name: typeof data?.name === 'string' ? data.name.trim() : data?.name,
    phone: normalizedPhone,
    email: typeof data?.email === 'string' ? data.email.trim().toLowerCase() || null : data?.email ?? null,
    address: typeof data?.address === 'string' ? data.address.trim() || null : data?.address ?? null,
  };
};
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

export const archiveClient = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const isArchived = req.body?.is_archived === false || req.body?.is_archived === 0 ? 0 : 1;
    try {
        const result = await query(
            'UPDATE clients SET is_archived = ? WHERE id = ? AND user_id = ?',
            [isArchived, id, req.user.id]
        ) as ResultSetHeader;
        if (!result || result.affectedRows === 0) {
            res.status(404).json({ error: 'Cliente não encontrado.' });
            return;
        }
        res.json({ success: true, id: Number(id), is_archived: !!isArchived });
    } catch (err) {
        console.error('[ARCHIVE CLIENT ERROR]', err);
        res.status(500).json({ error: 'Erro ao atualizar status do cliente.' });
    }
};

export const deleteClient = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    try {
        const orderRows = await query(
            'SELECT COUNT(*) as cnt FROM orders WHERE client_id = ? AND user_id = ?',
            [id, req.user.id]
        ) as any[];
        const orderCount = Number(orderRows?.[0]?.cnt || 0);
        if (orderCount > 0) {
            res.status(409).json({
                code: 'CLIENT_HAS_ORDERS',
                orderCount,
                error: `Este cliente possui ${orderCount} encomenda(s) registrada(s) e não pode ser excluído para preservar seu histórico financeiro. Você pode arquivá-lo.`
            });
            return;
        }

        const result = await query('DELETE FROM clients WHERE id = ? AND user_id = ?', [id, req.user.id]) as ResultSetHeader;
        if (!result || result.affectedRows === 0) {
            res.status(404).json({ error: 'Cliente não encontrado ou já foi excluído.' });
            return;
        }
        res.json({ success: true, deletedId: Number(id) });
    } catch (err: any) {
        if (err?.code === 'ER_ROW_IS_REFERENCED_2') {
            res.status(409).json({
                code: 'CLIENT_HAS_ORDERS',
                error: 'Este cliente possui encomendas vinculadas e não pode ser excluído. Você pode arquivá-lo.'
            });
            return;
        }
        console.error('[DELETE CLIENT ERROR]', err);
        res.status(500).json({ error: 'Erro ao excluir cliente.' });
    }
};
