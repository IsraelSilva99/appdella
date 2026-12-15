export class BusinessError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const numeric = (v: any) => (typeof v === 'number' || typeof v === 'string' && v.trim() !== '');
export const positiveId = (v: any) => numeric(v) && Number.isInteger(Number(v)) && Number(v) > 0;
export const positiveQuantity = (v: any) => numeric(v) && Number.isFinite(Number(v)) && Number(v) > 0;
export function validDate(v: any): boolean {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/.test(v)) return false;
  const day = v.slice(0, 10);
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day && Number.isFinite(new Date(v).getTime());
}
export function checkoutDeliveryDate(value: string): Date {
  const iso = value.length === 10 ? `${value}T00:00:00` : value.replace(' ', 'T');
  return new Date(iso + (/[zZ]$|[+-]\d\d:\d\d$/.test(iso) ? '' : '-03:00'));
}
export function validateCheckout(body: any) {
  for (const key of ['slug', 'customer_name', 'customer_phone']) {
    if (typeof body[key] !== 'string' || !body[key].trim()) throw new BusinessError(`${key} obrigatório.`);
  }
  if (!Array.isArray(body.items) || !body.items.length) throw new BusinessError('Informe os itens do pedido.');
  for (const item of body.items) {
    const quantity = Number(item?.quantity);
    if (!item || !positiveId(item.menu_item_id) || !numeric(item.quantity) || !Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
      throw new BusinessError('Item ou quantidade inválida.');
    }
  }
  if (!['delivery', 'pickup'].includes(body.delivery_type)) throw new BusinessError('Tipo de entrega inválido.');
  if (!['dinheiro', 'debito', 'credito', 'pix', 'vale'].includes(body.payment_method)) throw new BusinessError('Pagamento inválido.');
  if (!validDate(body.delivery_date) || !Number.isFinite(checkoutDeliveryDate(body.delivery_date).getTime()) || checkoutDeliveryDate(body.delivery_date).getTime() <= Date.now()) throw new BusinessError('Data de entrega deve ser válida e futura.');
  if (body.delivery_type === 'delivery' && (typeof body.delivery_address !== 'string' || !body.delivery_address.trim())) throw new BusinessError('Endereço obrigatório.');
}
export function storeIsOpen(store: any, date = new Date()) {
  const local = new Date(date.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const days = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  const minute = local.getHours() * 60 + local.getMinutes();
  const minutes = (v: string) => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
  const open = store.horario_abertura ? minutes(store.horario_abertura) : 0;
  const close = store.horario_fechamento ? minutes(store.horario_fechamento) : 1440;
  if (!Number.isFinite(open) || !Number.isFinite(close)) return false;
  if (close < open && minute < close) local.setDate(local.getDate() - 1);
  const configuredDays = String(store.dias_funcionamento || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const openDays = configuredDays === 'segunda a sexta' ? ['seg','ter','qua','qui','sex'] : configuredDays.split(',').map(d => d.trim().slice(0, 3));
  if (configuredDays && !openDays.includes(days[local.getDay()])) return false;
  return close < open ? minute >= open || minute < close : minute >= open && minute < close;
}
export const transitions: Record<string, string[]> = {
  pending: ['approved', 'cancelled'], approved: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'], ready: ['completed', 'cancelled'], completed: [], cancelled: []
};
export function canTransition(from: string, to: string) {
  return Object.prototype.hasOwnProperty.call(transitions, to) && (from === to || transitions[from]?.includes(to));
}
export function validateBatch(body: any, updating = false) {
  return positiveId(body.recipe_id) && positiveQuantity(body.quantity) && validDate(body.production_date)
    && (!body.expiry_date || validDate(body.expiry_date))
    && (body.order_id == null || body.order_id === '' || positiveId(body.order_id))
    && (updating ? ['planejado', 'em_producao', 'concluido', 'cancelado'].includes(body.status) : body.status == null || body.status === 'planejado');
}
