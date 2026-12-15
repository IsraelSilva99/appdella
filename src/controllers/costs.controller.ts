import { Response } from 'express';
import { query } from '../../db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

// -------------------------------------------------------
// LABOR CONFIG
// -------------------------------------------------------

export const getLaborConfig = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [config]: any = await query(
            'SELECT * FROM user_labor_config WHERE user_id = ?',
            [req.user.id]
        );
        res.json(config || { monthly_salary: 0, hours_per_day: 8, days_per_week: 5 });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch labor config' });
    }
};

export const saveLaborConfig = async (req: AuthRequest, res: Response): Promise<void> => {
    const { monthly_salary, hours_per_day, days_per_week } = req.body;
    try {
        await query(
            `INSERT INTO user_labor_config (user_id, monthly_salary, hours_per_day, days_per_week)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               monthly_salary = VALUES(monthly_salary),
               hours_per_day = VALUES(hours_per_day),
               days_per_week = VALUES(days_per_week)`,
            [req.user.id, monthly_salary || 0, hours_per_day || 8, days_per_week || 5]
        );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to save labor config' });
    }
};

// -------------------------------------------------------
// FIXED COSTS
// -------------------------------------------------------

export const getFixedCosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const costs = await query(
            'SELECT * FROM user_fixed_costs WHERE user_id = ? ORDER BY created_at DESC',
            [req.user.id]
        );
        res.json(costs);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch fixed costs' });
    }
};

export const createFixedCost = async (req: AuthRequest, res: Response): Promise<void> => {
    const { name, amount } = req.body;
    if (!name || amount == null) {
        res.status(400).json({ error: 'Nome e valor são obrigatórios' });
        return;
    }
    try {
        const result = await query(
            'INSERT INTO user_fixed_costs (user_id, name, amount) VALUES (?, ?, ?)',
            [req.user.id, name, amount]
        ) as ResultSetHeader;
        res.json({ id: result.insertId, user_id: req.user.id, name, amount, is_active: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create fixed cost' });
    }
};

export const updateFixedCost = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { name, amount, is_active } = req.body;
    try {
        await query(
            'UPDATE user_fixed_costs SET name = ?, amount = ?, is_active = ? WHERE id = ? AND user_id = ?',
            [name, amount, is_active, id, req.user.id]
        );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update fixed cost' });
    }
};

export const deleteFixedCost = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    try {
        const result = await query(
            'DELETE FROM user_fixed_costs WHERE id = ? AND user_id = ?',
            [id, req.user.id]
        ) as ResultSetHeader;
        if (result.affectedRows === 0) {
            res.status(404).json({ error: 'Not found' });
            return;
        }
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to delete fixed cost' });
    }
};

// -------------------------------------------------------
// VARIABLE COSTS
// -------------------------------------------------------

export const getVariableCosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [config]: any = await query(
            'SELECT * FROM user_variable_costs WHERE user_id = ?',
            [req.user.id]
        );
        res.json(config || { packaging_percent: 0, delivery_percent: 0, payment_fee_percent: 0, others_percent: 0 });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch variable costs' });
    }
};

export const saveVariableCosts = async (req: AuthRequest, res: Response): Promise<void> => {
    const { packaging_percent, delivery_percent, payment_fee_percent, others_percent } = req.body;
    try {
        await query(
            `INSERT INTO user_variable_costs (user_id, packaging_percent, delivery_percent, payment_fee_percent, others_percent)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               packaging_percent = VALUES(packaging_percent),
               delivery_percent = VALUES(delivery_percent),
               payment_fee_percent = VALUES(payment_fee_percent),
               others_percent = VALUES(others_percent)`,
            [req.user.id, packaging_percent || 0, delivery_percent || 0, payment_fee_percent || 0, others_percent || 0]
        );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to save variable costs' });
    }
};

// -------------------------------------------------------
// SUMMARY (used by Recipes page to auto-fill fields)
// -------------------------------------------------------

export const getCostsSummary = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [labor]: any = await query(
            'SELECT * FROM user_labor_config WHERE user_id = ?',
            [req.user.id]
        );

        const fixedCosts = await query(
            'SELECT SUM(amount) as total FROM user_fixed_costs WHERE user_id = ? AND is_active = TRUE',
            [req.user.id]
        ) as RowDataPacket[];

        const [variable]: any = await query(
            'SELECT * FROM user_variable_costs WHERE user_id = ?',
            [req.user.id]
        );

        const laborConfig = labor || { monthly_salary: 0, hours_per_day: 8, days_per_week: 5 };
        const monthlyFixedTotal = Number((fixedCosts[0] as any)?.total || 0);
        const variableConfig = variable || { packaging_percent: 0, delivery_percent: 0, payment_fee_percent: 0, others_percent: 0 };

        // Calculate monthly hours: hours_per_day × days_per_week × (52/12)
        const monthlyHours = Number(laborConfig.hours_per_day) * Number(laborConfig.days_per_week) * (52 / 12);

        // Cost per hour = (salary + fixed costs) / monthly hours
        const costPerHour = monthlyHours > 0
            ? (Number(laborConfig.monthly_salary) + monthlyFixedTotal) / monthlyHours
            : 0;

        // Total variable costs percentage (sum of all %)
        const totalVariablePercent =
            Number(variableConfig.packaging_percent) +
            Number(variableConfig.delivery_percent) +
            Number(variableConfig.payment_fee_percent) +
            Number(variableConfig.others_percent);

        res.json({
            labor: laborConfig,
            fixed_costs_total: monthlyFixedTotal,
            monthly_hours: Math.round(monthlyHours * 10) / 10,
            cost_per_hour: Math.round(costPerHour * 100) / 100,
            variable_costs: variableConfig,
            total_variable_percent: Math.round(totalVariablePercent * 100) / 100,
            // convenience fields for Recipes auto-fill
            suggested_labor_cost_per_hour: Math.round(costPerHour * 100) / 100,
            suggested_overhead_percentage: Math.round(totalVariablePercent * 100) / 100,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch costs summary' });
    }
};
