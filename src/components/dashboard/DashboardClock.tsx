import { CalendarDays, Clock3, Globe2 } from 'lucide-react';
import { useMemo } from 'react';
import { CountryFlag } from '@/components/common/CountryFlag';
import { Card, CardContent } from '@/components/ui/card';
import { useNow } from '@/hooks/use-now';
import { getCountry } from '@/lib/countries';
import { getDisplayTimeZone, getDisplayTimeZoneLabel } from '@/lib/device-timezone';
import { cn } from '@/lib/utils';

/**
 * Horloge permanente des tableaux de bord : date et heure courantes,
 * mises à jour chaque seconde à partir de l'heure du serveur, affichées
 * dans le fuseau horaire de l'appareil de l'utilisateur (téléphone,
 * tablette ou ordinateur), avec repli sur le fuseau du pays. Le drapeau
 * et le nom du pays restent affichés pour situer l'utilisateur.
 */
export function DashboardClock({
  countryCode,
  className,
}: {
  /** Pays de repli si le fuseau de l'appareil est indisponible (profil, sinon pays détecté). */
  countryCode?: string | null;
  className?: string;
}) {
  const now = useNow(1_000);
  const country = getCountry(countryCode);
  const timeZone = getDisplayTimeZone(countryCode);
  const timeZoneLabel = getDisplayTimeZoneLabel(countryCode);

  const { dateLabel, timeLabel, secondsLabel } = useMemo(() => {
    const date = new Date(now);
    const parts = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).formatToParts(date);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    const dateLabel = `${get('weekday')} ${get('day')} ${get('month')} ${get('year')}`;
    const timeParts = new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone,
    }).formatToParts(date);
    const t = (type: string) => timeParts.find((part) => part.type === type)?.value ?? '';
    return {
      dateLabel,
      timeLabel: `${t('hour')}:${t('minute')}`,
      secondsLabel: t('second'),
    };
  }, [now, timeZone]);

  return (
    <Card className={cn('min-w-0 border-border shadow-card', className)}>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
          <Clock3 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl font-bold tabular-nums tracking-tight">
              {timeLabel}
              <span className="ml-1 text-sm font-semibold text-muted-foreground">:{secondsLabel}</span>
            </span>
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              <span className="capitalize">{dateLabel}</span>
            </span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <CountryFlag code={country.code} name={country.name} className="h-3.5 w-5" />
            <span>{country.name}</span>
            <span aria-hidden="true">·</span>
            <Globe2 className="h-3.5 w-3.5" />
            <span className="capitalize-first">{timeZoneLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="text-primary">Heure synchronisée avec le serveur</span>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
