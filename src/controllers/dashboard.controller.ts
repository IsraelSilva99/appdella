import { Response } from 'express';
import { query } from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getStats = async (req: AuthRequest, res: Response): Promise<void> => {
    const userId = req.user.id;

    try {
        const [recipeCount] = await query('SELECT COUNT(*) as count FROM recipes WHERE user_id = ?', [userId]) as RowDataPacket[];
        const [ingredientCount] = await query('SELECT COUNT(*) as count FROM ingredients WHERE user_id = ?', [userId]) as RowDataPacket[];
        const [clientCount] = await query('SELECT COUNT(*) as count FROM clients WHERE user_id = ?', [userId]) as RowDataPacket[];
        const [orderCount] = await query('SELECT COUNT(*) as count FROM orders WHERE user_id = ?', [userId]) as RowDataPacket[];
        const [stockValue] = await query('SELECT SUM(stock_quantity * price_unit) as total FROM ingredients WHERE user_id = ?', [userId]) as RowDataPacket[];
        const [lowStock] = await query('SELECT COUNT(*) as count FROM ingredients WHERE user_id = ? AND stock_quantity <= min_stock_alert', [userId]) as RowDataPacket[];
        const [pendingOnline] = await query('SELECT COUNT(*) as count FROM online_orders WHERE user_id = ? AND status = "pending"', [userId]) as RowDataPacket[];
        const [activeOnline] = await query('SELECT COUNT(*) as count FROM online_orders WHERE user_id = ? AND status NOT IN ("completed", "cancelled")', [userId]) as RowDataPacket[];

        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
        sixMonthsAgo.setDate(1);

        const chartResults = await query(`
            SELECT 
                DATE_FORMAT(transaction_date, '%m') as m,
                DATE_FORMAT(transaction_date, '%Y') as y,
                type,
                SUM(amount) as total
            FROM (
                SELECT type, amount, transaction_date FROM transactions WHERE user_id = ? AND transaction_date >= ?
                UNION ALL
                SELECT 'receita' as type, total_amount as amount, COALESCE(paid_at, delivery_date) as transaction_date FROM orders o WHERE o.user_id = ? AND o.payment_status = 'paid' AND COALESCE(o.paid_at, o.delivery_date) >= ? AND NOT EXISTS (SELECT 1 FROM transactions tx WHERE tx.user_id = o.user_id AND tx.order_id = o.id AND tx.idempotency_key LIKE 'order_payment:%')
            ) combined
            GROUP BY y, m, type
        `, [userId, sixMonthsAgo, userId, sixMonthsAgo]) as RowDataPacket[];

        // Top 5 produtos mais vendidos (por pedidos)
        const topProducts = await query(`
            SELECT r.name, SUM(oi.quantity) as total_qty, SUM(oi.quantity * oi.unit_price) as total_revenue
            FROM order_items oi
            JOIN recipes r ON oi.recipe_id = r.id
            JOIN orders o ON oi.order_id = o.id
            WHERE o.user_id = ? AND o.status = 'completed'
            GROUP BY r.id, r.name
            ORDER BY total_qty DESC
            LIMIT 5
        `, [userId]) as RowDataPacket[];

        const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
        let chartData = [];

        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const mStr = String(d.getMonth() + 1).padStart(2, '0');
            const yStr = String(d.getFullYear());

            const monthRevenues = chartResults.filter(r => r.m === mStr && r.y === yStr && r.type === 'receita').reduce((sum, r) => sum + Number(r.total), 0);
            const monthCosts = chartResults.filter(r => r.m === mStr && r.y === yStr && r.type === 'despesa').reduce((sum, r) => sum + Number(r.total), 0);

            chartData.push({
                name: monthNames[d.getMonth()],
                value: monthRevenues,
                cost: monthCosts
            });
        }

        res.json({
            recipes: recipeCount.count,
            ingredients: ingredientCount.count,
            clients: clientCount.count,
            orders: orderCount.count,
            stockValue: stockValue.total || 0,
            lowStock: lowStock.count,
            pendingOnline: pendingOnline.count,
            activeOnline: activeOnline.count,
            chartData,
            topProducts
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
};

export const getUpcomingOrders = async (req: AuthRequest, res: Response): Promise<void> => {
    const userId = req.user.id;

    try {
        const orders = await query(`
            SELECT o.*, c.name as client_name 
            FROM orders o
            LEFT JOIN clients c ON o.client_id = c.id
            WHERE o.user_id = ? 
              AND o.delivery_date >= CURDATE()
              AND o.status NOT IN ('cancelled', 'completed')
            ORDER BY o.delivery_date ASC
            LIMIT 5
        `, [userId]) as any[];

        res.json(orders);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch upcoming orders' });
    }
};

