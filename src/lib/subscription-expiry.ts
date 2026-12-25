import { daysLeft } from '@/lib/format';
import type { Subscription } from '@/types/types';

/** À partir de ce nombre de jours restants, l'avertissement s'affiche. */
export const EXPIRY_WARNING_DAYS = 7;
/** À partir de ce nombre de jours restants, l'avertissement devient urgent. */
export const EXPIRY_URGENT_DAYS = 3;

export interface ExpiryStatus {
  remainingDays: number;
  expiresAt: string;
  urgent: boolean;
  trial: boolean;
  planName: string | null;
}

/**
 * Détermine si un abonnement (essai ou actif) est proche de l'expiration.
 * Renvoie null si l'abonnement est loin de l'échéance, déjà terminé
 * (les bandeaux existants couvrent ce cas) ou inexistant.
 */
export function getExpiryStatus(
  subscription: Pick<Subscription, 'status' | 'expires_at'> & { plan_name?: string | null } | null,
): ExpiryStatus | null {
  if (!subscription) return null;
  if (subscription.status !== 'trial' && subscription.status !== 'active') return null;
  const remaining = daysLeft(subscription.expires_at);
  if (remaining > EXPIRY_WARNING_DAYS) return null;
  return {
    remainingDays: remaining,
    expiresAt: subscription.expires_at,
    urgent: remaining <= EXPIRY_URGENT_DAYS,
    trial: subscription.status === 'trial',
    planName: subscription.plan_name ?? null,
  };
}
