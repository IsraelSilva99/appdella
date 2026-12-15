import { MercadoPagoConfig, Preference } from 'mercadopago';
import { getConnection } from '../../db';
import { decrypt } from '../utils/crypto';
import { BusinessError } from '../utils/checkoutRules';

// A preferência pertence ao pedido persistido; tentativas simultâneas reutilizam o link.
export async function ensureOnlinePayment(orderId: number, userId: number) {
  const conn = await getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.execute<any[]>('SELECT * FROM online_orders WHERE id = ? AND user_id = ? FOR UPDATE', [orderId, userId]);
    const order = orders[0];
    if (!order) throw new BusinessError('Pedido indisponível.', 404);
    if (order.status === 'cancelled' || order.payment_status === 'paid' || order.payment_status === 'refunded') return null;
    if (order.mp_preference_id && order.mp_init_point) return order.mp_init_point as string;
    if (!['pix', 'credito'].includes(order.payment_method)) return null;
    const [settings] = await conn.execute<any[]>('SELECT mp_access_token, mp_user_id FROM store_settings WHERE user_id = ?', [userId]);
    if (!settings[0]?.mp_access_token || !settings[0]?.mp_user_id) return null;
    const app = new URL(process.env.APP_URL || '');
    if (app.protocol !== 'https:') throw new BusinessError('APP_URL HTTPS obrigatória para pagamento online.', 422);
    const amount = Number(order.total);
    if (amount === 0) return null;
    if (!Number.isFinite(amount) || amount < 0) throw new BusinessError('Valor de pagamento inválido.', 422);
    const preference = new Preference(new MercadoPagoConfig({ accessToken: decrypt(settings[0].mp_access_token), options: { timeout: 10000 } }));
    const reference = JSON.stringify({ type: 'online_order_payment', order_id: orderId, user_id: userId });
    // Recupera preferência após eventual interrupção entre a API e o commit local.
    const previous = await preference.search({ options: { external_reference: reference } });
    const existing = previous.elements?.find((p: any) => p.external_reference === reference);
    const result = existing?.id ? await preference.get({ preferenceId: existing.id }) : await preference.create({
      requestOptions: { idempotencyKey: `online-order-${userId}-${orderId}` },
      body: {
        items: [{ id: String(orderId), title: `Pedido ${order.order_number}`, quantity: 1, unit_price: amount, currency_id: 'BRL' }],
        external_reference: reference,
        notification_url: `${app.origin}/api/payments/webhook`,
        back_urls: { success: `${app.origin}/tracking/${order.tracking_token}`, pending: `${app.origin}/tracking/${order.tracking_token}`, failure: `${app.origin}/tracking/${order.tracking_token}` },
        payment_methods: { excluded_payment_types: (order.payment_method === 'pix' ? ['credit_card', 'debit_card', 'ticket', 'atm'] : ['bank_transfer', 'debit_card', 'ticket', 'atm']).map(id => ({ id })) }
      }
    });
    if (!result.id || !result.init_point) throw new Error('Mercado Pago não retornou o link.');
    await conn.execute('UPDATE online_orders SET mp_preference_id = ?, mp_init_point = ? WHERE id = ? AND user_id = ?', [result.id, result.init_point, orderId, userId]);
    await conn.commit();
    return result.init_point as string;
  } catch (err) { await conn.rollback(); throw err; }
  finally { await conn.rollback(); conn.release(); }
}
