import { AlertTriangle, CalendarClock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useNow } from '@/hooks/use-now';
import { getCountry } from '@/lib/countries';
import { formatSubscriptionEnd } from '@/lib/format';
import { type ExpiryStatus, getExpiryStatus } from '@/lib/subscription-expiry';
import { fetchMyBusiness, fetchSubscriptionWithPlan } from '@/services/api';

/**
 * Avertissement d'expiration proche, visible sur toutes les pages de
 * l'espace professionnel (monté dans le shell pro). Il ne s'affiche que
 * lorsque l'abonnement expire dans 7 jours ou moins. La date et l'heure
 * exactes de fin sont affichées dans le fuseau horaire du pays du vendeur
 * (business.country_code, à défaut le pays du profil), et le statut est
 * recalculé périodiquement pour rester exact sans rechargement.
 */
export function SubscriptionExpiryWarning() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState<ExpiryStatus | null>(null);
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const now = useNow();

  const load = useCallback(async () => {
    if (!user) {
      setStatus(null);
      setCountryCode(null);
      return;
    }
    try {
      const business = await fetchMyBusiness(user.id);
      if (!business) {
        setStatus(null);
        setCountryCode(null);
        return;
      }
      const subscription = await fetchSubscriptionWithPlan(business.id);
      setStatus(getExpiryStatus(subscription));
      setCountryCode(business.country_code ?? profile?.country_code ?? null);
    } catch {
      // L'avertissement ne doit jamais bloquer l'interface en cas d'erreur.
      setStatus(null);
    }
  }, [user, profile?.country_code]);

  useEffect(() => {
    void load();
  }, [load]);

  // Recalcul du statut à chaque tick d'horloge : le bandeau disparaît dès
  // l'expiration effective et le nombre de jours restants reste juste.
  useEffect(() => {
    setStatus((current) => {
      if (!current) return current;
      const remaining = Math.max(
        0,
        Math.ceil((new Date(current.expiresAt).getTime() - now) / 86400000),
      );
      if (remaining > 7) return null;
      return { ...current, remainingDays: remaining, urgent: remaining <= 3 };
    });
  }, [now]);

  // Sur la page Abonnement, le bandeau d'état existant suffit : pas de doublon.
  if (!status || location.pathname === '/pro/subscription') return null;
  if (dismissedFor === status.expiresAt) return null;

  const dayLabel =
    status.remainingDays === 0
      ? "expire aujourd'hui"
      : status.remainingDays === 1
        ? 'expire demain'
        : `expire dans ${status.remainingDays} jours`;
  const country = getCountry(countryCode);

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
            {formatSubscriptionEnd(status.expiresAt, countryCode, country.name)}).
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
