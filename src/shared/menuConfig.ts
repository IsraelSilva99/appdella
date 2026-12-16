export const DEFAULT_MENU_ORDER: string[] = [
  'Início',
  'Custos e Preços',
  'Agenda de Encomendas',
  'Pedidos Online',
  'Produção do Dia',
  'Minha Vitrine',
  'Meu Dinheiro',
  'Comunidade',
  'Ajuda',
  'Ajustes',
  'Meu Perfil',
];

/**
 * Mapeia nomes antigos salvos em localStorage (`appdella_menu_order_<userId>`)
 * para os nomes atuais, preservando a ordem personalizada de quem já reordenou o menu.
 */
export const LEGACY_MENU_LABEL_MAP: Record<string, string> = {
  'Agenda': 'Agenda de Encomendas',
  'Precificação': 'Custos e Preços',
  'Preparação & Produção': 'Produção do Dia',
  'Minha Vitrine & Vendas': 'Minha Vitrine',
  'Fechamento de Caixa': 'Meu Dinheiro',
  'Apoio & Configurações': 'Ajustes',
};

export function resolveSavedMenuOrder(userId?: number | string | null): string[] {
  if (!userId) return [...DEFAULT_MENU_ORDER];
  try {
    const raw = localStorage.getItem(`appdella_menu_order_${userId}`);
    if (!raw) return [...DEFAULT_MENU_ORDER];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_MENU_ORDER];

    const mapped = parsed.map((label: string) => LEGACY_MENU_LABEL_MAP[label] || label);
    // Preserva a ordem do usuário e acrescenta novos itens (ex.: Ajuda) sem apagar personalização
    const merged = [...new Set([...mapped, ...DEFAULT_MENU_ORDER])].filter((item) =>
      DEFAULT_MENU_ORDER.includes(item)
    );
    return merged.length > 0 ? merged : [...DEFAULT_MENU_ORDER];
  } catch {
    return [...DEFAULT_MENU_ORDER];
  }
}
