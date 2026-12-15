// Regra oficial: margem de contribuição e impostos sobre o preço de venda.
export function technicalPrice(cost: number, margin: number, tax: number): number {
  if (![cost, margin, tax].every(Number.isFinite)) throw new Error('Precificação inválida.');
  return cost / (1 - Math.min(margin + tax, 99.99) / 100);
}
