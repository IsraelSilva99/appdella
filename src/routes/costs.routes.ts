import { Router } from 'express';
import { authenticateToken } from '../middlewares/auth.middleware';
import {
    getCostsSummary,
    getLaborConfig,
    saveLaborConfig,
    getFixedCosts,
    createFixedCost,
    updateFixedCost,
    deleteFixedCost,
    getVariableCosts,
    saveVariableCosts,
} from '../controllers/costs.controller';

const router = Router();

// All routes require authentication
router.use(authenticateToken as any);

// Summary (for Recipes auto-fill)
router.get('/summary', getCostsSummary as any);

// Labor config
router.get('/labor', getLaborConfig as any);
router.put('/labor', saveLaborConfig as any);

// Fixed costs CRUD
router.get('/fixed', getFixedCosts as any);
router.post('/fixed', createFixedCost as any);
router.put('/fixed/:id', updateFixedCost as any);
router.delete('/fixed/:id', deleteFixedCost as any);

// Variable costs
router.get('/variable', getVariableCosts as any);
router.put('/variable', saveVariableCosts as any);

export default router;
