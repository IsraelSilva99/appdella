import { verifyPaymentSeller } from '../services/paymentSeller.service';
import { Request, Response } from 'express';
import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';
import pool, { getConnection } from '../../db';
import crypto from 'crypto';
import dotenv from 'dotenv';
import axios from 'axios';
import { processOrderCompletion } from '../utils/orderProcessor';
import { recordOrderPaymentIdempotent } from '../services/orderPayment.service';
import { decrypt } from '../utils/crypto';
import { getProPlan } from '../shared/plans';

dotenv.config({ path: '.env.local' });

const MP_WEBHOOK_SECRET = (process.env.MP_WEBHOOK_SECRET || '').trim();
let hasWarnedMissingWebhookSecret = false;
const MP_WEBHOOK_ALLOW_INSECURE_TEST =
    process.env.NODE_ENV !== 'production' && process.env.MP_WEBHOOK_ALLOW_INSECURE_TEST === 'true';

const client = new MercadoPagoConfig({
    accessToken: process.env.MP_ACCESS_TOKEN || '',
    options: { timeout: 5000 }
});

function safeCompareHex(a: string, b: string): boolean {
    try {
        const aBuf = Buffer.from(a, 'hex');
        const bBuf = Buffer.from(b, 'hex');
        if (aBuf.length !== bBuf.length || aBuf.length === 0) return false;
        return crypto.timingSafeEqual(aBuf, bBuf);
    } catch {
        return false;
    }
}

function parseSignatureHeader(header: string): { ts?: string; v1?: string } {
    const parts = header.split(',').map((part) => part.trim());
    const parsed: { ts?: string; v1?: string } = {};

    for (const part of parts) {
        const [key, value] = part.split('=');
        if (!key || !value) continue;
        if (key === 'ts') parsed.ts = value;
        if (key === 'v1') parsed.v1 = value;
    }

    return parsed;
}

function isValidMercadoPagoWebhook(req: Request): boolean {
    if (!MP_WEBHOOK_SECRET) {
        if (!hasWarnedMissingWebhookSecret) {
            console.error('[SECURITY] MP_WEBHOOK_SECRET não configurado. Webhook rejeitado.');
            hasWarnedMissingWebhookSecret = true;
        }
        return false;
    }

    const signatureHeader = req.headers['x-signature'];
    const requestIdHeader = req.headers['x-request-id'];

    const xSignature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
    const xRequestId = Array.isArray(requestIdHeader) ? requestIdHeader[0] : requestIdHeader;

    if (!xSignature || !xRequestId) {
        if (process.env.NODE_ENV === 'development') {
            console.log('[DEBUG Webhook] Cabeçalhos ausentes ou incompletos:', {
                hasSignature: !!xSignature,
                hasRequestId: !!xRequestId
            });
        }
        return false;
    }

    const { ts, v1 } = parseSignatureHeader(xSignature);
    if (!ts || !v1) {
        if (process.env.NODE_ENV === 'development') {
            console.log('[DEBUG Webhook] Falha ao parsear x-signature:', xSignature);
        }
        return false;
    }

    const body = req.body || {};
    let dataId = '';

    // Prioridade correta para assinatura: data.id real do recurso
    if (body?.data?.id) {
        dataId = String(body.data.id);
    } else if (req.query['data.id']) {
        dataId = String(req.query['data.id']);
    } else if (typeof body.resource === 'string') {
        const match = body.resource.match(/\/v1\/payments\/(\d+)/i);
        if (match?.[1]) dataId = match[1];
    } else if (req.query.id) {
        dataId = String(req.query.id);
    } else if (body.id) {
        // Fallback para ID de notificação se não houver data.id (comum em testes)
        dataId = String(body.id);
    }

    const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;
    const calculated = crypto
        .createHmac('sha256', MP_WEBHOOK_SECRET)
        .update(manifest)
        .digest('hex');

    const isValid = safeCompareHex(calculated.toLowerCase(), v1.toLowerCase());

    if (process.env.NODE_ENV === 'development') {
        if (!isValid) {
            console.log('[DEBUG Webhook] ❌ Falha na assinatura:', {
                dataId: dataId || '(vazio)',
                xRequestId,
                ts,
                v1_prefix: v1.slice(0, 8),
                calculated_prefix: calculated.slice(0, 8),
                warning: dataId === '' ? '⚠️ dataId vazio - verifique formato do payload' : ''
            });
            console.log('[DEBUG Webhook] Manifest usado:', manifest);
        } else {
            console.log('[DEBUG Webhook] ✅ Assinatura validada com sucesso.');
        }
    }

    return isValid;
}

function extractPaymentId(req: Request): string | null {
    const body = req.body || {};

    // Log detalhado do payload para debug
    if (process.env.NODE_ENV === 'development') {
        console.log('[DEBUG Webhook] Payload recebido:', {
            hasData: !!body?.data,
            dataKeys: Object.keys(body?.data || {}),
            dataId: body?.data?.id,
            hasResource: !!body?.resource,
            resource: typeof body.resource === 'string' ? body.resource.substring(0, 100) : null,
            topic: body?.topic,
            type: body?.type,
            action: body?.action,
            hasId: !!body?.id,
            bodyId: body?.id
        });
    }

    // Formato mais confiável (novo): data.id
    const fromData = body?.data?.id?.toString();
    if (fromData) return fromData;

    // Alguns envios trazem data.id na query
    const fromQueryDataId = req.query['data.id']?.toString();
    if (fromQueryDataId) return fromQueryDataId;

    // Formato com resource URL: /v1/payments/{id}
    const resource = typeof body.resource === 'string' ? body.resource : '';
    if (resource) {
        const match = resource.match(/\/v1\/payments\/(\d+)/i);
        if (match?.[1]) {
            if (process.env.NODE_ENV === 'development') {
                console.log('[DEBUG Webhook] PaymentId extraído de resource URL:', match[1]);
            }
            return match[1];
        }
    }

    // Fallback legado (menos confiável) — mantém compatibilidade
    const fromQueryId = req.query.id?.toString();
    if (fromQueryId) return fromQueryId;

    // Último fallback: Se for production e o payload vier sem ID claro, 
    // tenta extrair de qualquer ID disponível no body
    if (body?.id && !isNaN(body.id)) {
        if (process.env.NODE_ENV === 'development') {
            console.log('[DEBUG Webhook] PaymentId extraído de body.id (último fallback):', body.id);
        }
        return String(body.id);
    }

    if (process.env.NODE_ENV === 'development') {
        console.warn('[DEBUG Webhook] ⚠️ Não foi possível extrair PaymentId do payload:');
        console.warn('[DEBUG Webhook] Body completo:', JSON.stringify(body, null, 2));
    }

    return null;
}

export const createCheckout = async (req: Request, res: Response) => {
    try {

        const { plan, affiliateCode } = req.body;
        const userId = (req as any).user?.id || 0;

        // Determinar a URL base dinamicamente se estiver em localhost/ngrok
        let appUrl = process.env.APP_URL || '';
        if (appUrl.includes('localhost') || !appUrl) {
            const protocol = req.headers['x-forwarded-proto'] || req.protocol;
            appUrl = `${protocol}://${req.get('host')}`;
        }

        const selectedPlan = getProPlan(plan);
        const title = selectedPlan.checkoutTitle;
        const price = selectedPlan.totalPrice;

        const external_reference = JSON.stringify({
            user_id: userId,
            affiliate_code: affiliateCode || null,
            plan_type: plan,
            timestamp: Date.now()
        });

        if (!client.accessToken) {
            console.error('Mercado Pago Access Token não configurado!');
            return res.status(500).json({ error: 'Configuração de pagamento incompleta no servidor.' });
        }

        const isLocalhost = appUrl.includes('localhost') || appUrl.includes('127.0.0.1');

        const preference = new Preference(client);
        const result = await preference.create({
            body: {
                items: [
                    {
                        id: plan === 'yearly' ? 'plan_pro_year' : 'plan_pro_month',
                        title: title,
                        description: `Assinatura ${title} para acesso ao AppDella Pro`,
                        category_id: 'services',
                        quantity: 1,
                        unit_price: price,
                        currency_id: 'BRL'
                    }
                ],
                external_reference: external_reference,
                notification_url: `${appUrl}/api/payments/webhook`,
                ...(isLocalhost ? {} : {
                    back_urls: {
                        success: `${appUrl}/profile?payment=success`,
                        failure: `${appUrl}/profile?payment=failure`,
                        pending: `${appUrl}/profile?payment=pending`,
                    },
                    auto_return: 'approved' as const,
                }),
            }
        });

        res.json({ init_point: result.init_point });
    } catch (error: any) {
        console.error('Erro ao acessar Mercado Pago:', error.message || error);
        res.status(500).json({
            error: 'Erro ao iniciar pagamento',
            details: error.message || 'Erro desconhecido'
        });
    }
};

export const handleWebhook = async (req: Request, res: Response) => {
    try {
        if (!isValidMercadoPagoWebhook(req)) {
            const liveModeRaw = req.body?.live_mode;
            const isTestEvent =
                liveModeRaw === false ||
                String(liveModeRaw).toLowerCase() === 'false' ||
                req.body?.topic === 'payment' ||
                req.query?.topic === 'payment' ||
                req.body?.type === 'payment' ||
                String(req.body?.action || '').startsWith('payment.');

            if (MP_WEBHOOK_ALLOW_INSECURE_TEST && isTestEvent) {
                console.warn('[SECURITY] Assinatura inválida no webhook de teste. Ignorando validação por configuração de desenvolvimento (MP_WEBHOOK_ALLOW_INSECURE_TEST).');
            } else {
                console.warn('[SECURITY] Webhook Mercado Pago rejeitado por assinatura inválida.');
                res.status(401).send('Unauthorized webhook signature');
                return;
            }
        }

        const { type, data } = req.body;
        const topic = req.query.topic || req.body.topic;
        const action = req.body.action;
        const sellerId = req.body.user_id?.toString();

        const isPaymentEvent = type === 'payment' || topic === 'payment' || req.query.type === 'payment' || (action && action.startsWith('payment.'));
        const paymentId = extractPaymentId(req);

        if (!isPaymentEvent) {
            // Ex.: merchant_order / outros eventos não usados por este fluxo
            return res.status(200).send('OK (Ignored non-payment event)');
        }

        if (!paymentId) {
            console.warn('[Webhook MP] Evento de pagamento sem paymentId. Ignorando.', {
                type,
                topic,
                action,
                hasData: !!data,
                hasResource: !!req.body?.resource
            });
            return res.status(200).send('OK (Missing payment id)');
        }

        if (isPaymentEvent && paymentId) {
            let paymentData: any;

            // 1. Tentar buscar detalhes do pagamento
            try {
                const mpPayment = new Payment(client);
                paymentData = await mpPayment.get({ id: paymentId });
            } catch (err: any) {
                const originalErrMsg = String(err?.message || '').toLowerCase();
                let fallbackErr: any = null;

                // Tenta fallback com token do seller, quando disponível
                if (sellerId) {
                    const [cookSettings] = await pool.query(
                        'SELECT mp_access_token FROM store_settings WHERE mp_user_id = ?',
                        [sellerId]
                    ) as any[];

                    if (cookSettings.length > 0 && cookSettings[0].mp_access_token) {
                        try {
                            const cookClient = new MercadoPagoConfig({
                                accessToken: decrypt(cookSettings[0].mp_access_token),
                                options: { timeout: 5000 }
                            });
                            const mpPaymentCook = new Payment(cookClient);
                            paymentData = await mpPaymentCook.get({ id: paymentId });
                        } catch (e: any) {
                            fallbackErr = e;
                        }
                    }
                }

                // Se fallback recuperou o pagamento, segue fluxo normal
                if (paymentData) {
                    // noop
                } else {
                    const fallbackErrMsg = String(fallbackErr?.message || '').toLowerCase();
                    const notFound =
                        originalErrMsg.includes('payment not found') ||
                        fallbackErrMsg.includes('payment not found');

                    if (notFound) {
                        console.warn(`[Webhook MP] Pagamento ${paymentId} não encontrado no momento (global/fallback). Evento ignorado.`);
                        return res.status(200).send('OK (Payment not found)');
                    }

                    throw (fallbackErr || err);
                }
            }


            let resourceRef: any = {};
            try { resourceRef = JSON.parse(paymentData.external_reference || '{}'); } catch {}
            if (!await verifyPaymentSeller(pool, paymentData, resourceRef)) {
                return res.status(422).send('Payment seller, resource or amount mismatch');
            }
            if (resourceRef.type === 'online_order_payment' && ['rejected', 'cancelled', 'refunded', 'charged_back'].includes(paymentData.status)) {
                const financialStatus = ['refunded', 'charged_back'].includes(paymentData.status) ? 'refunded' : 'failed';
                await pool.query("UPDATE online_orders SET payment_status = ? WHERE id = ? AND user_id = ? AND (payment_status IN ('pending','failed') OR ? = 'refunded')", [financialStatus, resourceRef.order_id, resourceRef.user_id, financialStatus]);
                if (financialStatus === 'refunded') {
                    const [linked] = await pool.query('SELECT internal_order_id FROM online_orders WHERE id = ? AND user_id = ?', [resourceRef.order_id, resourceRef.user_id]) as any[];
                    if (linked[0]?.internal_order_id) {
                        const marker = `[Estorno online #${resourceRef.order_id}: requer reversão financeira interna compatível]`;
                        await pool.query("UPDATE orders SET notes = CONCAT(COALESCE(notes, ''), '\n', ?) WHERE id = ? AND user_id = ? AND LOCATE(?, COALESCE(notes, '')) = 0", [marker, linked[0].internal_order_id, resourceRef.user_id, marker]);
                        console.warn(marker, { internal_order_id: linked[0].internal_order_id, user_id: resourceRef.user_id });
                    }
                }
                return res.status(200).send('OK');
            }

            if (paymentData.status === 'approved') {
                const [processed] = await pool.query('SELECT payment_id FROM processed_payments WHERE payment_id = ?', [paymentId]) as any[];
                if (processed.length > 0) {
                    console.log(`Pagamento ${paymentId} já foi ativado anteriormente. Ignorando.`);
                    return res.status(200).send('OK (Duplicated)');
                }

                let extRef: any = {};
                try {
                    extRef = JSON.parse(paymentData.external_reference || '{}');
                } catch (e) {
                    console.error(`[Webhook] Falha ao parsear external_reference: ${paymentData.external_reference}`);
                }

                const user_id = extRef.user_id || null;
                const buyer_email = paymentData.payer?.email || '';
                const sale_value = paymentData.transaction_amount || 0;

                const conn = await (pool as any).getConnection();
let transactionActive = false;
                try {
                    await conn.beginTransaction();
                    transactionActive = true;

                    // Usar try-catch interno para ignorar erro de duplicidade se dois webhooks chegarem ao mesmo tempo
                    try {
                        await conn.query('INSERT INTO processed_payments (payment_id) VALUES (?)', [paymentId]);
                    } catch (insErr: any) {
                        if (insErr.code === 'ER_DUP_ENTRY') {
                            console.log(`[Webhook] Pagamento ${paymentId} detectado como duplicado durante a transação. Ignorando.`);
                            if (transactionActive) { transactionActive = false; await conn.rollback(); }

                            return res.status(200).send('OK (Duplicated Race Condition)');
                        }
                        throw insErr;
                    }

                    if (extRef.type === 'order_payment') {
                        // --- PAGAMENTO DE ENCOMENDA ---
                        const [orderRows] = await conn.query(
                            'SELECT id, total_amount, down_payment_amount, payment_status FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
                            [extRef.order_id, extRef.user_id]
                        );
                        const orderRow = (orderRows as any[])[0];
                        if (orderRow) {
                            if (extRef.payment_type === 'down_payment') {
                                await conn.query(
                                    "UPDATE orders SET payment_status = IF(payment_status = 'paid', 'paid', 'partial'), down_payment_status = 'paid' WHERE id = ? AND user_id = ?",
                                    [extRef.order_id, extRef.user_id]
                                );
                                await recordOrderPaymentIdempotent(conn, extRef.user_id, orderRow, 'deposit');
                                console.log(`[✅ Sinal] Pedido #${extRef.order_id} teve o sinal pago.`);
                            } else {
                                await conn.query(
                                    "UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, NOW()), down_payment_status = IF(down_payment_amount > 0, 'paid', down_payment_status) WHERE id = ? AND user_id = ?",
                                    [extRef.order_id, extRef.user_id]
                                );
                                await recordOrderPaymentIdempotent(conn, extRef.user_id, orderRow, 'full');
                                console.log(`[✅ Encomenda] Pedido #${extRef.order_id} teve o pagamento confirmado.`);
                            }
                        }
                    } else if (extRef.type === 'online_order_payment') {
                        // Mesmo lock da aprovação: pagamento antes ou depois da conversão converge.
                        const [online] = await conn.query('SELECT internal_order_id, payment_status FROM online_orders WHERE id = ? AND user_id = ? FOR UPDATE', [extRef.order_id, extRef.user_id]);
                        if (online.length && online[0].payment_status !== 'refunded') {
                            await conn.query("UPDATE online_orders SET payment_status = 'paid' WHERE id = ? AND user_id = ?", [extRef.order_id, extRef.user_id]);
                            if (online[0].internal_order_id) {
                                await conn.query("UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, NOW()) WHERE id = ? AND user_id = ?", [online[0].internal_order_id, extRef.user_id]);
                            }
                        }
                    } else if (extRef.type === 'standalone_payment') {
                        // --- PAGAMENTO AVULSO ---
                        const paidAmount = Number(sale_value) || 0;
                        const [linkRows]: any = await conn.query(
                            'SELECT id, amount, status FROM standalone_payment_links WHERE mp_preference_id = ? AND user_id = ? FOR UPDATE',
                            [extRef.uuid, extRef.user_id]
                        );
                        if (linkRows?.length) {
                            const expectedAmount = Number(linkRows[0].amount) || 0;
                            if (Math.abs(paidAmount - expectedAmount) > 0.01) {
                                console.error(`[⚠️ Avulso] Divergência de valor no link ${extRef.uuid}: pago=${paidAmount}, esperado=${expectedAmount}. Ignorando atualização automática.`);
                            } else {
                                await conn.query(
                                    "UPDATE standalone_payment_links SET status = 'paid', paid_at = NOW() WHERE id = ? AND user_id = ?",
                                    [linkRows[0].id, extRef.user_id]
                                );
                                console.log(`[✅ Avulso] Pagamento do link ${extRef.uuid} confirmado (R$ ${paidAmount.toFixed(2)}).`);
                            }
                        } else if (paidAmount > 0) {
                            // Link foi removido antes da confirmação do MP: registra mesmo assim para não perder entrada real de dinheiro
                            await conn.query(
                                "INSERT INTO standalone_payment_links (user_id, mp_preference_id, init_point, description, amount, status, paid_at) VALUES (?, ?, '', ?, ?, 'paid', NOW())",
                                [extRef.user_id, extRef.uuid || String(paymentId), 'Cobrança Avulsa (link removido)', paidAmount]
                            );
                            console.log(`[✅ Avulso] Pagamento de link removido ${extRef.uuid} registrado (R$ ${paidAmount.toFixed(2)}).`);
                        }
                    } else {
                        // --- PLANO PRO / ASSINATURAS ---
                        const affiliate_code = extRef.affiliate_code || null;
                        const plan_type = extRef.plan_type || 'quarterly';
                        const pin = crypto.randomBytes(4).toString('hex').toUpperCase();

                        await conn.query('INSERT INTO license_pins (pin, plan_type, buyer_email, status) VALUES (?, ?, ?, ?)', [pin, plan_type, buyer_email, 'active']);

                        if (user_id && user_id > 0) {
                            let expirationDays = 90;
                            if (plan_type === 'quarterly') expirationDays = 90;
                            else if (plan_type === 'semiannual') expirationDays = 180;
                            else if (plan_type === 'yearly') expirationDays = 365;

                            await conn.query('UPDATE users SET is_pro = TRUE, pro_expires_at = DATE_ADD(GREATEST(COALESCE(pro_expires_at, NOW()), NOW()), INTERVAL ? DAY) WHERE id = ?', [expirationDays, user_id]);
                            await conn.query(`UPDATE license_pins SET status = 'used', used_by_user_id = ?, used_at = NOW() WHERE pin = ?`, [user_id, pin]);
                        }

                        if (affiliate_code) {
                            const [influencers] = await conn.query('SELECT id, commission_rate FROM influencers WHERE referral_code = ?', [affiliate_code]) as any[];
                            if (influencers.length > 0) {
                                const inf = influencers[0];
                                const commission_value = (sale_value * inf.commission_rate) / 100;
                                const available_at = new Date();
                                available_at.setDate(available_at.getDate() + 15);
                                await conn.query('INSERT INTO sales_commissions (payment_id, buyer_id, influencer_id, sale_value, commission_value, available_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [paymentId, user_id || null, inf.id, sale_value, commission_value, available_at, 'available']);
                            }
                        }
                    }

                    await conn.commit();
                    transactionActive = false;
                } catch (txError: any) {
                    if (transactionActive) { transactionActive = false; await conn.rollback(); }
                    throw txError;
                } finally {
                    try {
                        if (transactionActive) { transactionActive = false; await conn.rollback(); }
                    } finally { conn.release(); }
                }
            }
        }
        res.status(200).send('OK');
    } catch (error: any) {
        console.error('CRÍTICO: Erro no Webhook MP:', error.message || error);
        res.status(500).json({ error: 'Erro ao processar webhook' });
    }
};

export const redeemPin = async (req: Request, res: Response) => {
    const conn = await (pool as any).getConnection();
    let transactionActive = false;
    try {
        await conn.beginTransaction();
        transactionActive = true;

        const { pin } = req.body;
        const userId = (req as any).user.id;

        const [pins] = await conn.query('SELECT * FROM license_pins WHERE pin = ? AND status = \'active\' FOR UPDATE', [pin]) as any[];

        if (pins.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }

            return res.status(400).json({ error: 'PIN inválido ou já utilizado' });
        }

        const pinData = pins[0];
        // Determinar os dias baseado no plano do PIN, default para 30
        let expirationDays = 30;
        if (pinData.plan_type === 'quarterly') expirationDays = 90;
        else if (pinData.plan_type === 'semiannual') expirationDays = 180;
        else if (pinData.plan_type === 'yearly') expirationDays = 365;

        await conn.query(
            'UPDATE users SET is_pro = TRUE, pro_expires_at = DATE_ADD(GREATEST(COALESCE(pro_expires_at, NOW()), NOW()), INTERVAL ? DAY) WHERE id = ?',
            [expirationDays, userId]
        );

        await conn.query(
            'UPDATE license_pins SET status = \'used\', used_by_user_id = ?, used_at = NOW() WHERE id = ?',
            [userId, pinData.id]
        );

        await conn.commit();
        transactionActive = false;
        res.json({ message: `Plano ativado com sucesso!` });
    } catch (error) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('Erro ao resgatar PIN:', error);
        res.status(500).json({ error: 'Erro ao resgatar código' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const createOrderPreference = async (req: Request, res: Response) => {
    try {
        const { orderId, title, payment_type } = req.body;
        const userId = (req as any).user.id;

        const [settings] = await pool.query('SELECT mp_access_token FROM store_settings WHERE user_id = ?', [userId]) as any[];

        if (settings.length === 0 || !settings[0].mp_access_token) {
            return res.status(400).json({ error: 'Você precisa configurar sua chave da API do Mercado Pago no menu Configurações para gerar links de pagamento.' });
        }

        // Instanciamos um MercadoPagoConfig isolado por requisição com o token do usuário.
        // O cliente global do arquivo (‘client’) só é usado para webhook (Payment.get),
        // nunca para criar preferências de usuários.
        const userClient = new MercadoPagoConfig({
            accessToken: decrypt(settings[0].mp_access_token),
            options: { timeout: 5000 }
        });

        // Determinar a URL base dinamicamente se estiver em localhost/ngrok
        let appUrl = process.env.APP_URL || '';
        if (appUrl.includes('localhost') || !appUrl) {
            const protocol = req.headers['x-forwarded-proto'] || req.protocol;
            appUrl = `${protocol}://${req.get('host')}`;
        }

        // SEGURANÇA: Buscar o pedido no banco de dados para garantir que o valor não foi alterado no frontend
        const [orders] = await pool.query('SELECT total_amount, down_payment_amount, payment_status FROM orders WHERE id = ? AND user_id = ?', [orderId, userId]) as any[];

        if (orders.length === 0) {
            return res.status(404).json({ error: 'Pedido não encontrado para este usuário.' });
        }

        const realOrder = orders[0];
        const totalAmt = Number(realOrder.total_amount) || 0;
        const downAmt = Number(realOrder.down_payment_amount) || 0;
        const isBalanceAfterDeposit = payment_type !== 'down_payment' && realOrder.payment_status === 'partial' && downAmt > 0;
        const amount = payment_type === 'down_payment'
            ? downAmt
            : isBalanceAfterDeposit
                ? Math.max(0, totalAmt - downAmt)
                : totalAmt;

        if (amount <= 0) {
            return res.status(400).json({ error: 'Não é possível gerar um link de pagamento para um valor zerado.' });
        }

        const preference = new Preference(userClient);
        const result = await preference.create({
            body: {
                items: [
                    {
                        id: 'order',
                        title: title || 'Encomenda',
                        description: `Pagamento de pedido #${orderId} (${payment_type === 'down_payment' ? 'sinal' : 'valor total'})`,
                        category_id: 'food',
                        quantity: 1,
                        unit_price: amount,
                        currency_id: 'BRL'
                    }
                ],
                external_reference: JSON.stringify({
                    type: 'order_payment',
                    order_id: orderId,
                    user_id: userId,
                    payment_type: payment_type || 'full'
                }),
                notification_url: `${appUrl}/api/payments/webhook`,
                back_urls: {
                    success: `${appUrl}/profile?payment=success&order=${orderId}`,
                    failure: `${appUrl}/profile?payment=failure&order=${orderId}`,
                    pending: `${appUrl}/profile?payment=pending&order=${orderId}`,
                },
                auto_return: 'approved' as const,
            }
        });

        // Salvar o preference_id no pedido para facilitar rastreio no webhook
        await pool.query('UPDATE orders SET mp_preference_id = ? WHERE id = ? AND user_id = ?', [result.id, orderId, userId]);

        res.json({ init_point: result.init_point });
    } catch (error: any) {
        console.error('Erro ao gerar link de pagamento MP:', error.message || error);
        res.status(500).json({
            error: 'Erro ao gerar link de pagamento. Verifique se sua chave está correta nas Configurações.',
            details: error.message || 'Erro desconhecido'
        });
    }
};

export const createStandalonePreference = async (req: Request, res: Response) => {
    try {
        const { title, amount } = req.body;
        const userId = (req as any).user.id;

        const [settings] = await pool.query('SELECT mp_access_token FROM store_settings WHERE user_id = ?', [userId]) as any[];

        if (settings.length === 0 || !settings[0].mp_access_token) {
            return res.status(400).json({ error: 'Você precisa configurar sua chave da API do Mercado Pago no menu Configurações para gerar links.' });
        }

        // Instanciamos um MercadoPagoConfig isolado por requisição com o token do usuário.
        // Não há vazamento do token global do .env — o cliente global só é usado internamente
        // para leitura de pagamentos no webhook (Payment.get), nunca para criar preferências de usuário.
        const userClient = new MercadoPagoConfig({
            accessToken: decrypt(settings[0].mp_access_token),
            options: { timeout: 5000 }
        });

        const validAmount = Number(amount);
        if (isNaN(validAmount) || !Number.isFinite(validAmount) || validAmount <= 0 || validAmount > 10000) {
            return res.status(400).json({ error: 'O valor deve ser numérico, maior que zero e menor ou igual a R$ 10.000.' });
        }

        const linkUuid = crypto.randomUUID();

        const preference = new Preference(userClient);
        const result = await preference.create({
            body: {
                items: [
                    {
                        id: 'standalone',
                        title: title || 'Cobrança Avulsa',
                        description: title || 'Pagamento Avulso AppDella',
                        category_id: 'others',
                        quantity: 1,
                        unit_price: validAmount,
                        currency_id: 'BRL'
                    }
                ],
                external_reference: JSON.stringify({
                    type: 'standalone_payment',
                    uuid: linkUuid,
                    user_id: userId
                })
            }
        });

        await pool.query(
            'INSERT INTO standalone_payment_links (user_id, mp_preference_id, init_point, description, amount, status) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, linkUuid, result.init_point, title || 'Cobrança Avulsa', validAmount, 'pending']
        );

        res.json({ init_point: result.init_point });
    } catch (error: any) {
        console.error('Erro ao gerar link avulso MP:', error.message || error);
        res.status(500).json({
            error: 'Erro ao gerar link de pagamento. Verifique se sua chave está correta nas Configurações.',
            details: error.message || 'Erro desconhecido'
        });
    }
};

export const getStandaloneLinks = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user.id;
        const [links] = await pool.query(
            'SELECT * FROM standalone_payment_links WHERE user_id = ? ORDER BY created_at DESC',
            [userId]
        ) as any[];

        res.json(links);
    } catch (error: any) {
        console.error('Erro ao buscar histórico de links:', error);
        res.status(500).json({ error: 'Erro ao buscar histórico' });
    }
};

export const deleteStandaloneLink = async (req: Request, res: Response) => {
    const conn = await getConnection();
    let transactionActive = false;
    try {
        const userId = (req as any).user.id;
        const linkId = Number(req.params.id);
        if (!Number.isInteger(linkId) || linkId <= 0) {
            return res.status(400).json({ error: 'ID de link inválido.' });
        }

        await conn.beginTransaction();
        transactionActive = true;

        const [rows] = await conn.execute(
            'SELECT id, status, init_point FROM standalone_payment_links WHERE id = ? AND user_id = ? FOR UPDATE',
            [linkId, userId]
        ) as any[];

        if (!rows || rows.length === 0) {
            await conn.rollback();
            transactionActive = false;
            return res.status(404).json({ error: 'Link não encontrado.' });
        }

        if (rows[0].status === 'paid') {
            await conn.rollback();
            transactionActive = false;
            return res.status(400).json({ error: 'Links já pagos não podem ser excluídos para manter seu histórico financeiro.' });
        }

        // Tenta expirar a preferência no Mercado Pago para impedir pagamentos futuros pelo link antigo
        const initPoint = String(rows[0].init_point || '');
        let mpPrefId: string | null = null;
        try {
            if (initPoint) {
                const parsedUrl = new URL(initPoint);
                mpPrefId = parsedUrl.searchParams.get('pref_id');
            }
        } catch { /* URL inválida ou vazia */ }

        if (mpPrefId && !mpPrefId.startsWith('demo-')) {
            const [settings] = await conn.execute('SELECT mp_access_token FROM store_settings WHERE user_id = ?', [userId]) as any[];
            if (!settings?.length || !settings[0].mp_access_token) {
                await conn.rollback();
                transactionActive = false;
                return res.status(502).json({
                    error: 'Não foi possível desativar este link no Mercado Pago porque sua chave de API não está configurada. Configure a chave ou desative o link direto no Mercado Pago.'
                });
            }
            try {
                const userClient = new MercadoPagoConfig({
                    accessToken: decrypt(settings[0].mp_access_token),
                    options: { timeout: 5000 }
                });
                const preference = new Preference(userClient);
                await preference.update({
                    id: mpPrefId,
                    updatePreferenceRequest: {
                        expires: true,
                        expiration_date_to: new Date(Date.now() - 60_000).toISOString()
                    } as any
                });
            } catch (mpErr: any) {
                console.error(`[Standalone Link] Falha ao expirar preferência ${mpPrefId} no MP:`, mpErr?.message || mpErr);
                await conn.rollback();
                transactionActive = false;
                return res.status(502).json({
                    error: 'Não foi possível desativar o link no Mercado Pago. O link foi mantido na lista para evitar pagamentos sem registro; tente novamente ou desative-o no painel do Mercado Pago.'
                });
            }
        }

        const [delRes]: any = await conn.execute(
            "DELETE FROM standalone_payment_links WHERE id = ? AND user_id = ? AND status != 'paid'",
            [linkId, userId]
        );
        if (!delRes?.affectedRows) {
            await conn.rollback();
            transactionActive = false;
            return res.status(409).json({ error: 'Não foi possível excluir: o link pode já ter sido pago.' });
        }

        await conn.commit();
        transactionActive = false;
        res.json({ success: true });
    } catch (error: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('Erro ao excluir link avulso:', error);
        res.status(500).json({ error: 'Erro ao excluir link de pagamento' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally {
            conn.release();
        }
    }
};

