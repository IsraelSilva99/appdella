export function validateDeliverySettings(data: any): string | null {
  for (const field of ['delivery_fee', 'free_delivery_above', 'min_order_value']) {
    if (typeof data?.[field] !== 'number' || !Number.isFinite(data[field]) || data[field] < 0) return `${field} deve ser um número finito maior ou igual a zero.`;
  }
  for (const field of ['enable_delivery', 'enable_pickup']) {
    if (typeof data[field] !== 'boolean') return `${field} deve ser booleano.`;
  }
  if (!data.enable_delivery && !data.enable_pickup) return 'Ative entrega ou retirada.';
  return null;
}

export function validateStoreSettings(data: any): string | null {
  for (const field of ['horario_abertura', 'horario_fechamento']) {
    if (typeof data?.[field] !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(data[field])) return `${field} deve ter formato HH:MM válido.`;
  }
  if (typeof data.dias_funcionamento !== 'string') return 'Dias de funcionamento inválidos.';
  const days = data.dias_funcionamento.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!days || (days !== 'segunda a sexta' && !days.split(',').every(d => /^(dom(ingo)?|seg(unda(-feira)?)?|ter(ca(-feira)?)?|qua(rta(-feira)?)?|qui(nta(-feira)?)?|sex(ta(-feira)?)?|sab(ado)?)$/.test(d.trim())))) return 'Dias de funcionamento inválidos. Use Segunda a Sexta ou dias separados por vírgula.';
  for (const field of ['tempo_preparo_min', 'tempo_preparo_max']) {
    if (!Number.isInteger(data[field]) || data[field] < 0) return `${field} deve ser inteiro maior ou igual a zero.`;
  }
  if (data.tempo_preparo_min > data.tempo_preparo_max) return 'Tempo mínimo deve ser menor ou igual ao máximo.';
  for (const field of ['aceita_dinheiro', 'aceita_debito', 'aceita_credito', 'aceita_pix', 'aceita_vale']) {
    if (typeof data[field] !== 'boolean') return `${field} deve ser booleano.`;
  }
  return null;
}
