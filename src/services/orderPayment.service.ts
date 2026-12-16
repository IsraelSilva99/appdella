import type { RowDataPacket } from 'mysql2';

export interface OrderPaymentTarget {
  id: number;
  total_amount: number | string;
  down_payment_amount?: number | string | null;
}

async function insertIdempotentIncome(
  conn: any,
  userId: number,
  orderId: number,
  amount: number,
  description: string,
  idempotencyKey: string
): Promise<void> {
  if (amount <= 0) return;
  try {
    await conn.execute(
      "INSERT INTO transactions (user_id, order_id, idempotency_key, type, amount, description, transaction_date, notes) VALUES (?, ?, ?, 'receita', ?, ?, CURRENT_DATE(), ?)",
      [userId, orderId, idempotencyKey, amount.toFixed(2), description, 'Recebimento automático de encomenda']
    );
  } catch (err: any) {
    // UNIQUE KEY (user_id, idempotency_key) garante idempotência no nível do banco
    if (err?.code === 'ER_DUP_ENTRY') return;
    throw err;
  }
}

/**
 * Registra lançamentos financeiros de uma encomenda de forma estritamente idempotente
 * usando coluna dedicada `idempotency_key` (com índice UNIQUE (user_id, idempotency_key))
 * e `order_id` — não depende de texto editável em `notes`.
 */
export async function recordOrderPaymentIdempotent(
  conn: any,
  userId: number,
  order: OrderPaymentTarget,
  mode: 'deposit' | 'balance' | 'full'
): Promise<void> {
  const orderId = Number(order.id);
  const total = Number(order.total_amount) || 0;
  const downPayment = Number(order.down_payment_amount) || 0;
  if (total <= 0) return;

  const [existing] = await conn.execute(
    "SELECT idempotency_key FROM transactions WHERE user_id = ? AND order_id = ? AND idempotency_key LIKE 'order_payment:%'",
    [userId, orderId]
  ) as RowDataPacket[][];

  const keys = new Set(existing.map((r: any) => String(r.idempotency_key || '')));
  const fullKey = `order_payment:${orderId}:full`;
  const depositKey = `order_payment:${orderId}:deposit`;
  const balanceKey = `order_payment:${orderId}:balance`;

  if (keys.has(fullKey)) return;

  if (mode === 'deposit') {
    if (keys.has(depositKey) || downPayment <= 0) return;
    await insertIdempotentIncome(conn, userId, orderId, downPayment, `Sinal Encomenda #${orderId}`, depositKey);
    return;
  }

  if (mode === 'balance') {
    if (downPayment > 0 && !keys.has(depositKey)) {
      await insertIdempotentIncome(conn, userId, orderId, downPayment, `Sinal Encomenda #${orderId}`, depositKey);
    }
    if (keys.has(balanceKey)) return;
    const balance = downPayment > 0 ? Math.max(0, total - downPayment) : total;
    await insertIdempotentIncome(conn, userId, orderId, balance, `Saldo Encomenda #${orderId}`, balanceKey);
    return;
  }

  // mode === 'full'
  if (keys.has(depositKey)) {
    if (keys.has(balanceKey)) return;
    const balance = Math.max(0, total - downPayment);
    await insertIdempotentIncome(conn, userId, orderId, balance, `Saldo Encomenda #${orderId}`, balanceKey);
    return;
  }

  await insertIdempotentIncome(conn, userId, orderId, total, `Encomenda #${orderId}`, fullKey);
}
