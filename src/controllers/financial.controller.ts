import { validDate, positiveQuantity } from '../utils/checkoutRules';
import { Response } from 'express';
import { query } from '../../db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getCategories = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const categories = await query('SELECT * FROM financial_categories WHERE user_id = ?', [req.user.id]);
        res.json(categories);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch financial categories' });
    }
};

export const createCategory = async (req: AuthRequest, res: Response): Promise<void> => {
    const { name, type, color } = req.body;
    try {
        const result = await query(
            'INSERT INTO financial_categories (user_id, name, type, color) VALUES (?, ?, ?, ?)',
            [req.user.id, name, type, color || '#3b82f6']
        ) as ResultSetHeader;
        res.json({ id: result.insertId, name, type, color });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create financial category' });
    }
};

export const getTransactions = async (req: AuthRequest, res: Response): Promise<void> => {
    const { month } = req.query; // formato: 'YYYY-MM'
    try {
        let dateFilter = '';
        const params: any[] = [req.user.id, req.user.id, req.user.id];

        if (month && typeof month === 'string' && /^\d{4}-\d{2}$/.test(month)) {
            dateFilter = 'WHERE DATE_FORMAT(transaction_date, \'%Y-%m\') = ?';
            params.push(month);
        }

        const transactions = await query(`
      SELECT 
        id, category_id, type, amount, description, transaction_date, notes, created_at, category_name, category_color, source
      FROM (
        SELECT t.id, t.category_id, t.type, t.amount, t.description, t.transaction_date, t.notes, t.created_at, fc.name as category_name, fc.color as category_color, 'transaction' as source
        FROM transactions t
        LEFT JOIN financial_categories fc ON t.category_id = fc.id
        WHERE t.user_id = ?
        
        UNION ALL
        
        SELECT o.id, NULL as category_id, 'receita' as type, o.total_amount as amount, 
        CONCAT('Pedido #', o.id, IF(o.notes = 'Pedido Online', ' (Online)', '')) as description, 
        COALESCE(o.paid_at, o.delivery_date) as transaction_date, o.notes, o.created_at, 'Venda de Pedido' as category_name, '#10b981' as category_color, 'order' as source
        FROM orders o
        WHERE o.user_id = ? AND o.payment_status = 'paid'
          AND NOT EXISTS (SELECT 1 FROM transactions tx WHERE tx.user_id = o.user_id AND tx.order_id = o.id AND tx.idempotency_key LIKE 'order_payment:%')

        UNION ALL
        
        SELECT s.id, NULL as category_id, 'receita' as type, s.amount as amount, 
        s.description as description, 
        s.paid_at as transaction_date, 'Link de Pagamento Avulso' as notes, s.created_at, 'Cobrança Avulsa' as category_name, '#3b82f6' as category_color, 'standalone' as source
        FROM standalone_payment_links s
        WHERE s.user_id = ? AND s.status = 'paid'
      ) as combined
      ${dateFilter}
      ORDER BY transaction_date DESC, created_at DESC
    `, params);
        res.json(transactions);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch transactions' });
    }
};

export const createTransaction = async (req: AuthRequest, res: Response): Promise<void> => {
    const { category_id, type, amount, description, transaction_date, notes } = req.body;
    if (!['receita', 'despesa'].includes(type) || !positiveQuantity(amount) || !validDate(transaction_date)) {
        res.status(400).json({ error: 'Transação inválida.' }); return;
    }

    try {
        if (category_id) {
            const catCheck = await query('SELECT id FROM financial_categories WHERE id = ? AND user_id = ?', [category_id, req.user.id]) as RowDataPacket[];
            if (catCheck.length === 0) {
                res.status(403).json({ error: 'Categoria inválida ou não pertence a você' });
                return;
            }
        }

        const result = await query(`
      INSERT INTO transactions (user_id, category_id, type, amount, description, transaction_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [req.user.id, category_id || null, type, amount, description, transaction_date, notes || null]) as ResultSetHeader;

        res.json({ id: result.insertId, success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create transaction' });
    }
};

export const updateTransaction = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { category_id, type, amount, description, transaction_date, notes } = req.body;
    if (!['receita', 'despesa'].includes(type) || !positiveQuantity(amount) || !validDate(transaction_date)) {
        res.status(400).json({ error: 'Transação inválida.' }); return;
    }

    try {
        if (category_id) {
            const catCheck = await query('SELECT id FROM financial_categories WHERE id = ? AND user_id = ?', [category_id, req.user.id]) as RowDataPacket[];
            if (catCheck.length === 0) {
                res.status(403).json({ error: 'Categoria inválida ou não pertence a você' });
                return;
            }
        }

        await query(`
      UPDATE transactions 
      SET category_id = ?, type = ?, amount = ?, description = ?, transaction_date = ?, notes = ?
      WHERE id = ? AND user_id = ?
    `, [category_id || null, type, amount, description, transaction_date, notes || null, id, req.user.id]);

        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update transaction' });
    }
};

export const deleteTransaction = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
        const result = await query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [id, req.user.id]) as ResultSetHeader;
        if (result.affectedRows === 0) {
            res.status(404).json({ error: 'Not found' });
            return;
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete transaction' });
    }
};

export const getSummary = async (req: AuthRequest, res: Response): Promise<void> => {
    const { startDate, endDate } = req.query;
    const userId = req.user.id;

    try {
        const baseQuery = `
      SELECT 
        type,
        SUM(amount) as total
      FROM (
        SELECT type, amount, transaction_date FROM transactions WHERE user_id = ?
        UNION ALL
        SELECT 'receita' as type, total_amount as amount, COALESCE(paid_at, delivery_date) as transaction_date FROM orders o WHERE o.user_id = ? AND o.payment_status = 'paid' AND NOT EXISTS (SELECT 1 FROM transactions tx WHERE tx.user_id = o.user_id AND tx.order_id = o.id AND tx.idempotency_key LIKE 'order_payment:%')
        UNION ALL
        SELECT 'receita' as type, amount, paid_at as transaction_date FROM standalone_payment_links WHERE user_id = ? AND status = 'paid'
      ) as combined
    `;

        const params: any[] = [userId, userId, userId];

        if (startDate && endDate) {
            const results = await query(
                `${baseQuery} WHERE transaction_date BETWEEN ? AND ? GROUP BY type`,
                [...params, startDate, endDate]
            ) as RowDataPacket[];

            const receitas = Number(results.find((r: any) => r.type === 'receita')?.total || 0);
            const despesas = Number(results.find((r: any) => r.type === 'despesa')?.total || 0);
            const lucro = receitas - despesas;
            const margem = receitas > 0 ? (lucro / receitas) * 100 : 0;

            res.json({ receitas, despesas, lucro, margem });
        } else {
            const results = await query(`${baseQuery} GROUP BY type`, params) as RowDataPacket[];

            const receitas = Number(results.find((r: any) => r.type === 'receita')?.total || 0);
            const despesas = Number(results.find((r: any) => r.type === 'despesa')?.total || 0);
            const lucro = receitas - despesas;
            const margem = receitas > 0 ? (lucro / receitas) * 100 : 0;

            res.json({ receitas, despesas, lucro, margem });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to get financial summary' });
    }
};
