import type { RowDataPacket } from 'mysql2';

export interface OrderPaymentTarget {
  id: number;
  total_amount: number | string;
  down_payment_amount?: number | string | null;
}

/**
 * Registra lançamentos financeiros de uma encomenda de forma estritamente idempotente
 * (usando marcador `[ORDER_PAYMENT:orderId:mode]` dentro de transação com lock `FOR UPDATE`).
 *
 * Regras:
 * - `deposit`: lança apenas o sinal (`[ORDER_PAYMENT:id:deposit]`) se ainda não existir `:deposit` nem `:full`.
 * - `balance`: lança o saldo (`total - sinal`) como `:balance`. Se houver sinal configurado e `:deposit` ainda não tiver sido lançado, lança também `:deposit` para não perder a receita do sinal.
 * - `full`: se `:deposit` já existir, lança apenas o `:balance` restante; caso contrário, lança o valor total como `:full`.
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
    'SELECT notes FROM transactions WHERE user_id = ? AND notes LIKE ?',
    [userId, `%[ORDER_PAYMENT:${orderId}:%`]
  ) as RowDataPacket[][];

  const hasFull = existing.some((r: any) => String(r.notes || '').includes(`[ORDER_PAYMENT:${orderId}:full]`));
  const hasDeposit = existing.some((r: any) => String(r.notes || '').includes(`[ORDER_PAYMENT:${orderId}:deposit]`));
  const hasBalance = existing.some((r: any) => String(r.notes || '').includes(`[ORDER_PAYMENT:${orderId}:balance]`));

  if (hasFull) return;

  if (mode === 'deposit') {
    if (hasDeposit || downPayment <= 0) return;
    await conn.execute(
      "INSERT INTO transactions (user_id, type, amount, description, transaction_date, notes) VALUES (?, 'receita', ?, ?, CURRENT_DATE(), ?)",
      [userId, downPayment.toFixed(2), `Sinal Encomenda #${orderId}`, `[ORDER_PAYMENT:${orderId}:deposit]`]
    );
    return;
  }

  if (mode === 'balance') {
    if (downPayment > 0 && !hasDeposit) {
      await conn.execute(
        "INSERT INTO transactions (user_id, type, amount, description, transaction_date, notes) VALUES (?, 'receita', ?, ?, CURRENT_DATE(), ?)",
        [userId, downPayment.toFixed(2), `Sinal Encomenda #${orderId}`, `[ORDER_PAYMENT:${orderId}:deposit]`]
      );
    }
    if (hasBalance) return;
    const balance = downPayment > 0 ? Math.max(0, total - downPayment) : total;
    if (balance <= 0) return;
    await conn.execute(
      "INSERT INTO transactions (user_id, type, amount, description, transaction_date, notes) VALUES (?, 'receita', ?, ?, CURRENT_DATE(), ?)",
      [userId, balance.toFixed(2), `Saldo Encomenda #${orderId}`, `[ORDER_PAYMENT:${orderId}:balance]`]
    );
    return;
  }

  // mode === 'full'
  if (hasDeposit) {
    if (hasBalance) return;
    const balance = Math.max(0, total - downPayment);
    if (balance <= 0) return;
    await conn.execute(
      "INSERT INTO transactions (user_id, type, amount, description, transaction_date, notes) VALUES (?, 'receita', ?, ?, CURRENT_DATE(), ?)",
      [userId, balance.toFixed(2), `Saldo Encomenda #${orderId}`, `[ORDER_PAYMENT:${orderId}:balance]`]
    );
    return;
  }

  await conn.execute(
    "INSERT INTO transactions (user_id, type, amount, description, transaction_date, notes) VALUES (?, 'receita', ?, ?, CURRENT_DATE(), ?)",
    [userId, total.toFixed(2), `Encomenda #${orderId}`, `[ORDER_PAYMENT:${orderId}:full]`]
  );
}
