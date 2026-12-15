export const FREE_LIMITS = {
  recipes: 2,
  production: 2,
  ingredients: 5,
} as const;

export const PRO_LIMITS = {
  recipes: 999999,
  production: 999999,
  ingredients: 999999,
} as const;

export type SubscriptionStatus = 'free' | 'active' | 'expired';

export interface SubscriptionSource {
  is_pro?: boolean | number | null;
  pro_expires_at?: string | Date | null;
}

export function getSubscriptionState(source?: SubscriptionSource | null, now = new Date()) {
  const hasProFlag = !!source?.is_pro;
  const rawExpiresAt = source?.pro_expires_at ?? null;

  if (!hasProFlag) {
    return {
      status: 'free' as SubscriptionStatus,
      isActive: false,
      isExpired: false,
      pro_expires_at: rawExpiresAt,
    };
  }

  if (!rawExpiresAt) {
    return {
      status: 'active' as SubscriptionStatus,
      isActive: true,
      isExpired: false,
      pro_expires_at: rawExpiresAt,
    };
  }

  const expiresAt = new Date(rawExpiresAt);
  const isValidDate = !Number.isNaN(expiresAt.getTime());
  const isExpired = isValidDate ? expiresAt.getTime() <= now.getTime() : false;

  return {
    status: (isExpired ? 'expired' : 'active') as SubscriptionStatus,
    isActive: !isExpired,
    isExpired,
    pro_expires_at: rawExpiresAt,
  };
}

export function getPlanLimits(source?: SubscriptionSource | null) {
  return getSubscriptionState(source).isActive ? PRO_LIMITS : FREE_LIMITS;
}

export function normalizeUserSubscription<T extends SubscriptionSource & Record<string, any>>(user: T | null | undefined) {
  if (!user) return user;

  const subscription = getSubscriptionState(user);

  return {
    ...user,
    is_pro: subscription.isActive,
    pro_status: subscription.status,
  };
}