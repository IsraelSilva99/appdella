import express from 'express';
import { createCheckout, handleWebhook, redeemPin, createOrderPreference, createStandalonePreference, getStandaloneLinks, deleteStandaloneLink } from '../controllers/payment.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = express.Router();

// Checkout (Inicia pagamento)
router.post('/checkout', authenticateToken, createCheckout);

// Order Preference (Gera link mercado pago para clientes)
router.post('/preference', authenticateToken, createOrderPreference);

// Ativar com PIN
router.post('/redeem', authenticateToken, redeemPin);

// Link Avulso (Pagamentos independentes)
router.post('/standalone-link', authenticateToken, createStandalonePreference);
router.get('/standalone-link', authenticateToken, getStandaloneLinks);
router.delete('/standalone-link/:id', authenticateToken, deleteStandaloneLink);

// Webhook (Público, Mercado Pago vai bater aqui)
router.post('/webhook', handleWebhook);

export default router;
