// O external_reference identifica o recurso, mas não prova quem recebeu o dinheiro.
export async function verifyPaymentSeller(db: any, payment: any, reference: any) {
  const type = reference.type;
  if (!['order_payment', 'online_order_payment', 'standalone_payment'].includes(type)) return true;
  const [settings] = await db.query('SELECT mp_user_id FROM store_settings WHERE user_id = ?', [reference.user_id]);
  if (!settings[0]?.mp_user_id || String(settings[0].mp_user_id) !== String(payment.collector_id)) return false;
  let rows: any[];
  if (type === 'standalone_payment') {
    [rows] = await db.query('SELECT id, amount FROM standalone_payment_links WHERE mp_preference_id = ? AND user_id = ?', [reference.uuid, reference.user_id]);
  } else {
    const table = type === 'order_payment' ? 'orders' : 'online_orders';
    [rows] = await db.query(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`, [reference.order_id, reference.user_id]);
  }
  if (rows.length !== 1) return false;
  const expected = Number(type === 'standalone_payment' ? rows[0].amount : type === 'online_order_payment' ? rows[0].total : reference.payment_type === 'down_payment' ? rows[0].down_payment_amount : rows[0].total_amount);
  const paid = Number(payment.transaction_amount);
  return Number.isFinite(expected) && expected > 0 && Number.isFinite(paid) && payment.currency_id === 'BRL' && Math.abs(paid - expected) <= 0.05;
}
