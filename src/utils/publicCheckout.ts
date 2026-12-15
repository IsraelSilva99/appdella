export function checkoutDeliveryFee(subtotal: number, couponDiscount: number, deliveryType: string, settings: any) {
  const subtotalAfterDiscount = Math.max(0, subtotal - couponDiscount);
  if (deliveryType !== 'delivery') return 0;
  const threshold = Number(settings?.free_delivery_above || 0);
  const normalFee = Number(settings?.delivery_fee || 0);
  return threshold > 0 && subtotalAfterDiscount >= threshold ? 0 : normalFee;
}

export function availablePaymentMethods(settings: any) {
  const online = Boolean(settings?.mp_configured);
  return [
    { id: 'pix', label: 'Pix', sub: 'Pagamento online via Mercado Pago', enabled: settings?.aceita_pix && online },
    { id: 'credito', label: online ? 'Cartão de Crédito' : 'Cartão na entrega/retirada', sub: online ? 'Pagamento online via Mercado Pago' : 'Pagamento presencial', enabled: settings?.aceita_credito },
    { id: 'debito', label: 'Cartão de Débito', sub: 'Pagamento presencial', enabled: settings?.aceita_debito },
    { id: 'dinheiro', label: 'Dinheiro', sub: 'Pagamento presencial', enabled: settings?.aceita_dinheiro },
    { id: 'vale', label: 'Vale', sub: 'Pagamento presencial', enabled: settings?.aceita_vale }
  ].filter(method => Boolean(method.enabled));
}

export function availableDeliveryTypes(settings: any) {
  return ['pickup', 'delivery'].filter(type => Boolean(settings?.[`enable_${type}`]));
}
