export type ProPlanId = 'quarterly' | 'semiannual' | 'yearly';

export interface ProPlanConfig {
  id: ProPlanId;
  label: string;
  checkoutTitle: string;
  months: number;
  monthlyPrice: number;
  totalPrice: number;
  savingsPercent: number;
  popular?: boolean;
}

/**
 * Fonte única de preços oficiais do Plano Pro AppDella.
 * Usada pelo backend (checkout Mercado Pago), ProUpgradeModal, Profile e LandingPage.
 */
export const PRO_PLANS: Record<ProPlanId, ProPlanConfig> = {
  quarterly: {
    id: 'quarterly',
    label: 'Trimestral',
    checkoutTitle: 'Plano Pro Trimestral - AppDella',
    months: 3,
    monthlyPrice: 79.9,
    totalPrice: 239.7,
    savingsPercent: 0,
  },
  semiannual: {
    id: 'semiannual',
    label: 'Semestral',
    checkoutTitle: 'Plano Pro Semestral - AppDella',
    months: 6,
    monthlyPrice: 59.9,
    totalPrice: 359.4,
    savingsPercent: 25,
    popular: true,
  },
  yearly: {
    id: 'yearly',
    label: 'Anual',
    checkoutTitle: 'Plano Pro Anual - AppDella',
    months: 12,
    monthlyPrice: 49.9,
    totalPrice: 598.8,
    savingsPercent: 38,
  },
};

export const PRO_PLAN_LIST: ProPlanConfig[] = [
  PRO_PLANS.quarterly,
  PRO_PLANS.semiannual,
  PRO_PLANS.yearly,
];

export function getProPlan(plan?: string): ProPlanConfig {
  if (plan === 'semiannual') return PRO_PLANS.semiannual;
  if (plan === 'yearly') return PRO_PLANS.yearly;
  return PRO_PLANS.quarterly;
}

export function formatPlanBRL(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
