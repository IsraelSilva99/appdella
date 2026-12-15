import { BusinessError } from './checkoutRules';

const transitions: Record<string, string[]> = {
  orcamento: ['pending', 'cancelled'], pending: ['completed', 'cancelled'],
  completed: [], cancelled: []
};

export function assertInternalTransition(order: { status: string; stock_applied_at: any }, target: string) {
  // Repetir o mesmo estado é idempotente, mas nunca reabre um estado terminal.
  if (order.stock_applied_at && order.status !== 'completed') throw new BusinessError('Estoque já aplicado; pedido exige reconciliação explícita.', 409);
  if (target === order.status) return;
  if (!transitions[order.status]?.includes(target)) throw new BusinessError('Transição de encomenda inválida.', 409);
}

export async function lockProductionOrder(conn: any, orderId: number, userId: number) {
  const [orders] = await conn.execute('SELECT id, status, stock_applied_at FROM orders WHERE id = ? AND user_id = ? FOR UPDATE', [orderId, userId]);
  if (!orders.length) throw new BusinessError('Pedido inválido ou não pertence a você.', 403);
  if (orders[0].stock_applied_at || ['completed', 'cancelled'].includes(orders[0].status)) {
    throw new BusinessError('Encomenda encerrada; seus lotes não podem provocar nova baixa de estoque.', 409);
  }
  return orders[0];
}
