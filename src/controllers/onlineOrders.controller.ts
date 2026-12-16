import { getSubscriptionState } from '../utils/subscription';
import { ensureOnlinePayment } from '../services/onlinePayment.service';
import { onlineOrderPagination } from '../utils/pagination';
import { BusinessError, validateCheckout, storeIsOpen, canTransition, checkoutDeliveryDate } from '../utils/checkoutRules';
import { Request, Response } from 'express';
import pool, { getConnection } from '../../db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import { verifyTurnstileToken } from '../utils/turnstile';
import { createNotification, eventBus } from '../../server';
import crypto from 'crypto';
import type { PoolConnection } from 'mysql2/promise';

export const createOnlineOrder = async (req: Request, res: Response): Promise<void> => {
    const {
        slug, customer_name, customer_email, customer_phone, delivery_type,
        delivery_address, delivery_date, payment_method, coupon_code,
        coupon_discount, items, notes, turnstileToken
    } = req.body;

    try { validateCheckout(req.body); } catch (err: any) { res.status(400).json({ error: err.message }); return; }

    // Verificar Turnstile
    const isHuman = await verifyTurnstileToken(turnstileToken);
    if (!isHuman) {
        res.status(400).json({ error: 'Falha na verificação de segurança (CAPTCHA). Tente novamente.' });
        return;
    }

    const conn = await getConnection();
let transactionActive = false;
    let savedOrder: { orderId: number; user_id: number; finalOrderNumber: string; trackingToken: string; total: number };

    try {
        const [menus] = await conn.execute<RowDataPacket[]>('SELECT id, user_id FROM menus WHERE slug = ? AND is_active = 1', [slug]);
        if (menus.length !== 1) throw new BusinessError('Cardápio indisponível.', 404);
        const menu = menus[0];
        const user_id = menu.user_id;

        const today = new Date();
        const dateStr = today.toISOString().slice(2, 10).replace(/-/g, ''); // YYMMDD

        const trackingToken = crypto.randomBytes(32).toString('hex');
        const tempOrderNumber = `TEMP-${trackingToken.substring(0, 8)}`;

        // Validar Loja, Configurações e Delivery
        const [storeRows] = await conn.execute<RowDataPacket[]>(`
            SELECT s.loja_online, s.horario_abertura, s.horario_fechamento, s.dias_funcionamento,
                   s.aceita_dinheiro, s.aceita_debito, s.aceita_credito, s.aceita_pix, s.aceita_vale,
                   u.is_active, u.is_pro, u.pro_expires_at,
                   (COALESCE(s.mp_access_token, '') <> '' AND COALESCE(s.mp_user_id, '') <> '') AS mp_configured,
                   d.enable_delivery, d.enable_pickup, d.min_order_value, d.delivery_fee, d.free_delivery_above
            FROM store_settings s
            JOIN users u ON s.user_id = u.id
            LEFT JOIN delivery_settings d ON d.user_id = s.user_id
            WHERE s.user_id = ?
        `, [user_id]);

        if (storeRows.length === 0) {
            throw new BusinessError('A loja não está configurada.');
        }

        const store = storeRows[0];
        if (!getSubscriptionState({ is_pro: store.is_pro, pro_expires_at: store.pro_expires_at }).isActive) throw new BusinessError('Cardápio indisponível: assinatura Pro inativa.', 403);
        const minOrder = Number(store.min_order_value || 0);
        const deliveryFee = Number(store.delivery_fee || 0);
        const freeDeliveryAbove = Number(store.free_delivery_above || 0);
        if (![minOrder, deliveryFee, freeDeliveryAbove].every(v => Number.isFinite(v) && v >= 0)) throw new BusinessError('Configuração de entrega inválida.', 422);
        if (!storeIsOpen(store)) throw new BusinessError('A loja está fora do horário de funcionamento.', 409);

        if (!store.is_active || !store.loja_online) {
            throw new BusinessError('A loja não está recebendo pedidos no momento.');
        }

        // Validar método de pagamento
        const pmMap: Record<string, number> = {
            'dinheiro': store.aceita_dinheiro,
            'debito': store.aceita_debito,
            'credito': store.aceita_credito,
            'pix': store.aceita_pix,
            'vale': store.aceita_vale
        };
        if (payment_method === 'pix' && (!store.aceita_pix || !store.mp_configured)) {
            throw new BusinessError('PIX online não está disponível nesta loja.');
        }
        if (!payment_method || !pmMap[payment_method]) {
            throw new BusinessError('O método de pagamento escolhido não é aceito por esta loja.');
        }

        // Validar tipo de entrega
        if (delivery_type === 'delivery') {
            if (!store.enable_delivery) throw new BusinessError('A loja não aceita delivery no momento.');
            if (!delivery_address) throw new BusinessError('O endereço de entrega é obrigatório.');
        } else {
            if (!store.enable_pickup) throw new BusinessError('A loja não aceita retirada no local no momento.');
        }

        let subtotal = 0;
        const validatedItems = [];

        for (const item of items) {
            let realPrice = 0;
            let recipeName = '';
            let finalRecipeId: number;

            if (item.menu_item_id) {
                const [miRows] = await conn.execute<RowDataPacket[]>(`
                    SELECT mi.price, mi.variations, r.name as recipe_name, r.id as recipe_id
                    FROM menu_items mi
                    JOIN recipes r ON mi.recipe_id = r.id
                    JOIN menu_sections ms ON mi.section_id = ms.id
                    JOIN menus m ON ms.menu_id = m.id
                    LEFT JOIN recipe_availability ra ON ra.recipe_id = r.id
                    WHERE mi.id = ? AND m.id = ? AND m.is_active = 1 AND m.user_id = ? AND r.user_id = m.user_id AND mi.is_visible = 1 AND COALESCE(ra.is_available, 1) = 1
                `, [item.menu_item_id, menu.id, user_id]);

                if (miRows.length === 0) {
                    throw new BusinessError('O item não está disponível neste cardápio.');
                }

                const mi = miRows[0];
                realPrice = Number(mi.price);
                recipeName = mi.recipe_name;
                finalRecipeId = mi.recipe_id;

                if (item.variation_id != null) {
                    let parsedVariations: any = null;
                    if (mi.variations) {
                        try { parsedVariations = typeof mi.variations === 'string' ? JSON.parse(mi.variations) : mi.variations; } catch (e) {}
                    }
                    if (!parsedVariations?.enabled || !Array.isArray(parsedVariations.options)) throw new BusinessError('Variação inválida.');
                    if (parsedVariations?.enabled && parsedVariations?.options) {
                        const opt = parsedVariations.options.find((o: any) => o.id === item.variation_id);
                        if (opt) {
                            realPrice = Number(opt.price);
                            recipeName = `${recipeName} - ${opt.name}`;
                        } else {
                            throw new BusinessError(`Variação inválida para o item "${recipeName}".`);
                        }
                    }
                }
            }

            if (isNaN(realPrice) || realPrice <= 0 || !isFinite(realPrice)) {
                throw new BusinessError(`Preço inválido (R$ 0) para o produto "${recipeName}".`);
            }

            const quantity = Number(item.quantity);
            if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
                throw new BusinessError(`Quantidade inválida para o produto "${recipeName}".`);
            }

            subtotal += realPrice * quantity;

            validatedItems.push({
                menu_item_id: item.menu_item_id,
                variation_id: item.variation_id ?? null,
                recipe_id: finalRecipeId,
                recipe_name: recipeName,
                unit_price: realPrice,
                quantity: quantity,
                notes: item.notes || null,
                total_price: realPrice * quantity
            });
        }



        let discount = 0;
        let validCouponCode: string | null = null;

        await conn.beginTransaction();
        transactionActive = true;

        if (coupon_code) {
            const [coupons] = await conn.execute<RowDataPacket[]>(
                `SELECT * FROM coupons WHERE user_id = ? AND code = ? AND is_active = TRUE FOR UPDATE`,
                [user_id, coupon_code.toUpperCase()]
            );

            if (coupons.length > 0) {
                const coupon = coupons[0];
                coupon.min_order_value = Number(coupon.min_order_value || 0);
                coupon.discount_value = Number(coupon.discount_value);
                if (![coupon.min_order_value, coupon.discount_value].every(v => Number.isFinite(v) && v >= 0)) throw new BusinessError('Cupom inválido.');
                const now = new Date();

                const isValid = 
                    (!coupon.valid_from || new Date(coupon.valid_from) <= now) &&
                    (!coupon.valid_until || new Date(coupon.valid_until) >= now) &&
                    (subtotal >= coupon.min_order_value) &&
                    (!coupon.max_uses || coupon.used_count < coupon.max_uses);

                if (isValid) {
                    validCouponCode = coupon.code;
                    if (coupon.discount_type === 'percentage') {
                        discount = (subtotal * coupon.discount_value) / 100;
                    } else {
                        discount = Number(coupon.discount_value);
                    }
                    if (discount > subtotal) discount = subtotal; // Prevent negative total

                    // Increment count
                    await conn.execute(
                        'UPDATE coupons SET used_count = used_count + 1 WHERE code = ? AND user_id = ?',
                        [validCouponCode, user_id]
                    );
                }
            }
        }

        if (delivery_type === 'delivery' && subtotal < minOrder) {
            throw new BusinessError(`O pedido mínimo para entrega é de R$ ${minOrder.toFixed(2)}.`);
        }

        // --- Calcula Frete pelo Backend ---
        let calculatedDeliveryFee = 0;
        const discountValue = Number(discount) || 0;
        const totalItemsWithDiscount = Math.max(0, subtotal - discountValue);

        if (delivery_type === 'delivery') {
            const freeAbove = freeDeliveryAbove;
            const fee = deliveryFee;

            if (freeAbove <= 0 || totalItemsWithDiscount < freeAbove) {
                calculatedDeliveryFee = fee;
            }
        }

        const total = Math.round((subtotal + calculatedDeliveryFee - discountValue) * 100) / 100;
        if (!Number.isFinite(total) || total < 0) throw new BusinessError('Total inválido.');

        const [result] = await conn.execute<ResultSetHeader>(
            `INSERT INTO online_orders (
        order_number, tracking_token, user_id, customer_name, customer_email, customer_phone,
        delivery_type, delivery_address, delivery_date, delivery_fee, payment_method,
        coupon_code, coupon_discount, subtotal, total, notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
            [
                tempOrderNumber, trackingToken, user_id, customer_name, customer_email || null, customer_phone,
                delivery_type, delivery_address || null, checkoutDeliveryDate(delivery_date).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }), calculatedDeliveryFee,
                payment_method, validCouponCode, discount, subtotal, total, notes || null
            ]
        );

        const orderId = result.insertId;
        const finalOrderNumber = `ORD-${dateStr}-${orderId.toString().padStart(4, '0')}`;

        await conn.execute(
            'UPDATE online_orders SET order_number = ? WHERE id = ?',
            [finalOrderNumber, orderId]
        );

        for (const item of validatedItems) {
            await conn.execute(
                'INSERT INTO online_order_items (order_id, recipe_id, recipe_name, quantity, unit_price, total_price, notes, menu_item_id, variation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [orderId, item.recipe_id, item.recipe_name, item.quantity, item.unit_price, item.total_price, item.notes, item.menu_item_id, item.variation_id]
            );
        }

        await conn.commit();
        transactionActive = false;
        savedOrder = { orderId, user_id, finalOrderNumber, trackingToken, total };
    } catch (err: any) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        if (!(err instanceof BusinessError)) console.error('Create online order error:', err);
        res.status(err instanceof BusinessError ? err.status : 500).json({ error: err.message || 'Erro ao processar o pedido online.' });
        return;
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
    const { orderId, user_id, finalOrderNumber, trackingToken, total } = savedOrder;
    try {
        let init_point: string | null = null;
        let payment_error: string | null = null;
        try { init_point = await ensureOnlinePayment(orderId, user_id); }
        catch { payment_error = 'Não foi possível iniciar o pagamento. Tente novamente no acompanhamento.'; }

        // Criar notificação no sistema (já emite SSE via createNotification)
        await createNotification(
            user_id,
            'order',
            'Novo Pedido Recebido!',
            `O cliente ${customer_name} acabou de fazer o pedido #${finalOrderNumber} no valor de R$ ${total.toFixed(2)}.`,
            '/online-orders'
        ).catch(err => console.error('Falha na notificação do pedido:', err));

        // Emitir evento SSE de pedido criado (para atualizar lista e contador em tempo real)
        eventBus.emitToUser(user_id, 'order_created', {
            order_number: finalOrderNumber,
            customer_name,
            total,
            status: 'pending'
        });

        res.json({ success: true, order_number: finalOrderNumber, tracking_token: trackingToken, init_point, payment_error });
    } catch (err) {
        console.error('Notificação do pedido online:', err);
        res.status(500).json({ error: 'Erro após salvar o pedido online.' });
    }

};

export const listOnlineOrders = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const status = req.query.status as string;
        const { page, limit, offset } = onlineOrderPagination(req.query);

        let queryStr = `
            SELECT o.*,
                   COALESCE((SELECT SUM(oi.quantity) FROM online_order_items oi WHERE oi.order_id = o.id), 0) AS items_count
            FROM online_orders o
            WHERE o.user_id = ?`;
        const params: any[] = [req.user.id];

        if (status && status !== 'all') {
            queryStr += ' AND o.status = ?';
            params.push(status);
        }

        queryStr += ` ORDER BY o.created_at DESC LIMIT ${limit} OFFSET ${offset}`;

        const [orders] = await pool.query(queryStr, params);

        let countQuery = 'SELECT COUNT(*) as total FROM online_orders WHERE user_id = ?';
        const countParams: any[] = [req.user.id];
        if (status && status !== 'all') {
            countQuery += ' AND status = ?';
            countParams.push(status);
        }

        const [countResult] = await pool.query(countQuery, countParams) as RowDataPacket[];
        const total = countResult[0].total;

        res.json({
            data: orders,
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        console.error('List Orders Error:', err);
        res.status(500).json({ error: 'Erro ao listar pedidos online.' });
    }
};

export const getPendingCount = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [rows] = await pool.query(
            'SELECT COUNT(*) as count FROM online_orders WHERE user_id = ? AND status = \'pending\'',
            [req.user.id]
        ) as any[];
        res.json({ count: rows[0].count });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar contagem de pendentes.' });
    }
};

export const getOnlineOrderDetail = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [orders] = await pool.query(
            'SELECT * FROM online_orders WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        ) as RowDataPacket[];

        if (orders.length === 0) {
            res.status(404).json({ error: 'Pedido não encontrado.' });
            return;
        }

        const [items] = await pool.query(
            'SELECT * FROM online_order_items WHERE order_id = ?',
            [req.params.id]
        );

        res.json({ ...orders[0], items });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar detalhes do pedido.' });
    }
};

export const updateOnlineOrderStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    const { status } = req.body;
    const conn = await getConnection();
    let transactionActive = false;
    try {
        await conn.beginTransaction();
        transactionActive = true;

        const [orders] = await conn.execute(
            'SELECT * FROM online_orders WHERE id = ? AND user_id = ? FOR UPDATE',
            [req.params.id, req.user.id]
        ) as any[];

        if (orders.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(404).json({ error: 'Pedido não encontrado.' });
            return;
        }

        const order = orders[0];

        if (!canTransition(order.status, status)) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(409).json({ error: 'Transição de status inválida.' });
            return;
        }
        if (status === 'approved' && ['pending', 'approved'].includes(order.status) && !order.internal_order_id) {
            // Criar ou encontrar cliente
            const [clients] = await conn.execute(
                'SELECT id FROM clients WHERE user_id = ? AND phone = ? LIMIT 1',
                [req.user.id, order.customer_phone]
            ) as any;

            let clientId;
            if (clients.length > 0) {
                clientId = clients[0].id;
            } else {
                const [newClient] = await conn.execute(
                    'INSERT INTO clients (user_id, name, phone, address) VALUES (?, ?, ?, ?)',
                    [req.user.id, order.customer_name, order.customer_phone, order.delivery_address || '']
                ) as any;
                clientId = newClient.insertId;
            }

            // Inserir em orders
            const [result] = await conn.execute(
                'INSERT INTO orders (user_id, client_id, delivery_date, total_amount, notes, status, payment_status, shipping_cost, down_payment_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [req.user.id, clientId, order.delivery_date || new Date(), order.total, `Pedido Online #${order.order_number}\n${order.notes || ''}`, 'pending', order.payment_status === 'paid' ? 'paid' : 'pending', order.delivery_fee || 0, 0]
            ) as any;
            const internalOrderId = result.insertId;
            if (order.payment_status === 'paid') await conn.execute('UPDATE orders SET paid_at = COALESCE(paid_at, NOW()) WHERE id = ? AND user_id = ?', [internalOrderId, req.user.id]);
            await conn.execute('UPDATE online_orders SET internal_order_id = ? WHERE id = ? AND user_id = ?', [internalOrderId, order.id, req.user.id]);

            // Pegar itens do pedido online
            const [items] = await conn.execute(
                'SELECT * FROM online_order_items WHERE order_id = ?',
                [order.id]
            ) as any[];

            for (const item of items) {
                await conn.execute(
                    'INSERT INTO order_items (order_id, recipe_id, quantity, unit_price) VALUES (?, ?, ?, ?)',
                    [internalOrderId, item.recipe_id, item.quantity, item.unit_price]
                );
            }
        }

        await conn.execute(
            'UPDATE online_orders SET status = ? WHERE id = ? AND user_id = ?',
            [status, req.params.id, req.user.id]
        );

        await conn.commit();
        transactionActive = false;

        // Emitir evento SSE — painel atualiza instantaneamente sem polling
        eventBus.emitToUser(req.user.id, 'order_updated', {
            id: Number(req.params.id),
            status
        });

        res.json({ success: true });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('Update online order status error:', err);
        res.status(500).json({ error: 'Erro ao atualizar status do pedido.' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const trackOnlineOrder = async (req: Request, res: Response): Promise<void> => {
    try {
        const [orders] = await pool.query(
            'SELECT id, order_number, tracking_token, status, payment_status, mp_init_point, created_at, total, subtotal, delivery_fee, coupon_discount, delivery_type, payment_method, customer_name FROM online_orders WHERE tracking_token = ?',
            [req.params.orderNumber]
        ) as RowDataPacket[];

        if (orders.length === 0) {
            res.status(404).json({ error: 'Pedido não encontrado.' });
            return;
        }

        res.json(orders[0]);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao rastrear pedido.' });
    }
};

export const retryOnlinePayment = async (req: Request, res: Response): Promise<void> => {
    try {
        const [orders] = await pool.query<RowDataPacket[]>('SELECT id, user_id FROM online_orders WHERE tracking_token = ?', [req.params.orderNumber]);
        if (!orders.length) { res.status(404).json({ error: 'Pedido não encontrado.' }); return; }
        const init_point = await ensureOnlinePayment(orders[0].id, orders[0].user_id);
        res.json({ init_point });
    } catch (err: any) { res.status(err instanceof BusinessError ? err.status : 502).json({ error: 'Não foi possível iniciar o pagamento. Tente novamente.' }); }
};


export const updateOnlinePaymentStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    if (req.body?.payment_status !== 'paid') { res.status(400).json({ error: 'Status de pagamento inválido.' }); return; }
    let conn: PoolConnection | undefined;
    try {
        conn = await getConnection();
        await conn.beginTransaction();
        const [rows] = await conn.execute<RowDataPacket[]>('SELECT id, status, payment_status, internal_order_id FROM online_orders WHERE id = ? AND user_id = ? FOR UPDATE', [req.params.id, req.user.id]);
        const order = rows[0];
        if (!order) throw new BusinessError('Pedido não encontrado.', 404);
        if (order.status === 'cancelled' || order.payment_status === 'refunded') throw new BusinessError('Não é possível registrar pagamento neste pedido.', 409);
        if (order.internal_order_id) {
            const [internal] = await conn.execute<RowDataPacket[]>('SELECT id FROM orders WHERE id = ? AND user_id = ? FOR UPDATE', [order.internal_order_id, req.user.id]);
            if (!internal.length) throw new BusinessError('Encomenda vinculada indisponível.', 409);
            await conn.execute("UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, NOW()) WHERE id = ? AND user_id = ?", [order.internal_order_id, req.user.id]);
        }
        await conn.execute("UPDATE online_orders SET payment_status = 'paid' WHERE id = ? AND user_id = ?", [order.id, req.user.id]);
        await conn.commit();
        res.json({ success: true, payment_status: 'paid' });
    } catch (error) {
        if (conn) await conn.rollback();
        res.status(error instanceof BusinessError ? error.status : 500).json({ error: error instanceof BusinessError ? error.message : 'Erro ao registrar pagamento.' });
    } finally { conn?.release(); }
};
