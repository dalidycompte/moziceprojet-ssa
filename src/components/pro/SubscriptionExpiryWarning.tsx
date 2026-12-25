import { AlertTriangle, CalendarClock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { formatDate } from '@/lib/format';
import { getExpiryStatus, type ExpiryStatus } from '@/lib/subscription-expiry';
import { fetchMyBusiness, fetchSubscriptionWithPlan } from '@/services/api';

/**
 * Avertissement d'expiration proche, visible sur toutes les pages de
 * l'espace professionnel (monté dans le shell pro). Il ne s'affiche que
 * lorsque l'abonnement expire dans 7 jours ou moins.
 */
export function SubscriptionExpiryWarning() {
  const { user } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState<ExpiryStatus | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setStatus(null);
      return;
    }
    try {
      const business = await fetchMyBusiness(user.id);
      if (!business) {
        setStatus(null);
        return;
      }
      const subscription = await fetchSubscriptionWithPlan(business.id);
      setStatus(getExpiryStatus(subscription));
    } catch {
      // L'avertissement ne doit jamais bloquer l'interface en cas d'erreur.
      setStatus(null);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  // Sur la page Abonnement, le bandeau d'état existant suffit : pas de doublon.
  if (!status || location.pathname === '/pro/subscription') return null;
  if (dismissedFor === status.expiresAt) return null;

  const dayLabel =
    status.remainingDays === 0
      ? "expire aujourd'hui"
      : status.remainingDays === 1
        ? 'expire demain'
        : `expire dans ${status.remainingDays} jours`;

  return (
    <div
      role="alert"
      className={
        status.urgent
          ? 'mb-4 flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between'
          : 'mb-4 flex flex-col gap-3 rounded-lg border border-warning/50 bg-warning/15 p-4 sm:flex-row sm:items-center sm:justify-between'
      }
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={
            status.urgent
              ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-destructive/15 text-destructive'
              : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-warning/25 text-warning'
          }
        >
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-balance">
            Attention : votre abonnement {status.trial ? "d'essai" : status.planName ?? 'Mozice Pro'} {dayLabel} (
            {formatDate(status.expiresAt)}).
          </p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            À l’expiration, vos annonces seront masquées du public et n’apparaîtront plus dans le fil d’actualité ni
            dans les résultats de recherche. Renouvelez dès maintenant pour conserver votre visibilité — aucune
            donnée n’est supprimée.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-12 sm:pl-0">
        <Button asChild size="sm" className="shrink-0">
          <Link to="/pro/subscription">
            <CalendarClock className="mr-2 h-4 w-4" aria-hidden="true" />
            Renouveler maintenant
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="shrink-0"
          onClick={() => setDismissedFor(status.expiresAt)}
        >
          Plus tard
        </Button>
      </div>
    </div>
  );
}
