import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useNow } from '@/hooks/use-now';
import { getDisplayTimeZone, getDisplayTimeZoneLabel } from '@/lib/device-timezone';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

interface CalendarDay {
  year: number;
  month: number; // 0-11
  day: number;
  inMonth: boolean;
  isToday: boolean;
}

/** Découpe un instant dans le fuseau donné (année, mois, jour du calendrier local). */
function partsInTimeZone(instant: number, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    timeZone,
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month') - 1, day: get('day') };
}

/**
 * Calendrier professionnel des tableaux de bord : navigation par mois et
 * par année, bouton « Aujourd'hui », jour courant mis en évidence.
 * Les jours sont calculés dans le fuseau horaire de l'appareil de
 * l'utilisateur (téléphone, tablette ou ordinateur) afin que
 * « aujourd'hui » corresponde à sa date locale, même en voyage.
 */
export function DashboardCalendar({
  countryCode,
  className,
}: {
  countryCode?: string | null;
  className?: string;
}) {
  const now = useNow(30_000);
  const timeZone = getDisplayTimeZone(countryCode);
  const timeZoneLabel = getDisplayTimeZoneLabel(countryCode);

  const today = useMemo(() => partsInTimeZone(now, timeZone), [now, timeZone]);
  const [cursor, setCursor] = useState(() => {
    const t = partsInTimeZone(Date.now(), timeZone);
    return { year: t.year, month: t.month };
  });

  const days = useMemo<CalendarDay[]>(() => {
    const { year, month } = cursor;
    // Premier jour du mois affiché, aligné sur lundi (semaine commençant le lundi).
    const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: CalendarDay[] = [];
    for (let i = firstWeekday; i > 0; i -= 1) {
      const d = new Date(Date.UTC(year, month, 1 - i));
      cells.push({ year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), inMonth: false, isToday: false });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        year,
        month,
        day,
        inMonth: true,
        isToday: year === today.year && month === today.month && day === today.day,
      });
    }
    while (cells.length % 7 !== 0) {
      const last = cells[cells.length - 1];
      const d = new Date(Date.UTC(last.year, last.month, last.day + 1));
      cells.push({ year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), inMonth: false, isToday: false });
    }
    return cells;
  }, [cursor, today]);

  const monthLabel = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(cursor.year, cursor.month, 1)));

  const moveMonth = (delta: number) =>
    setCursor((current) => {
      const d = new Date(Date.UTC(current.year, current.month + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
    });
  const moveYear = (delta: number) => setCursor((current) => ({ year: current.year + delta, month: current.month }));

  return (
    <Card className={cn('min-w-0 border-border shadow-card', className)}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Calendrier</CardTitle>
        <p className="text-xs text-muted-foreground">Date du jour selon l'{timeZoneLabel}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => moveYear(-1)} aria-label="Année précédente">
              <ChevronLeft className="h-3 w-3" />
              <ChevronLeft className="-ml-2.5 h-3 w-3" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => moveMonth(-1)} aria-label="Mois précédent">
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
          <p className="min-w-0 flex-1 truncate text-center text-sm font-semibold capitalize">{monthLabel}</p>
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => moveMonth(1)} aria-label="Mois suivant">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => moveYear(1)} aria-label="Année suivante">
              <ChevronRight className="h-3 w-3" />
              <ChevronRight className="-ml-2.5 h-3 w-3" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={`Calendrier ${monthLabel}`}>
          {WEEKDAYS.map((label) => (
            <span key={label} className="py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </span>
          ))}
          {days.map((cell, index) => (
            <span
              key={`${cell.year}-${cell.month}-${cell.day}-${index}`}
              aria-current={cell.isToday ? 'date' : undefined}
              title={cell.isToday ? "Aujourd'hui" : undefined}
              className={cn(
                'flex aspect-square items-center justify-center rounded-md text-sm tabular-nums',
                cell.inMonth ? 'text-foreground' : 'text-muted-foreground/50',
                cell.isToday && 'bg-primary font-bold text-primary-foreground',
              )}
            >
              {cell.day}
            </span>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => setCursor({ year: today.year, month: today.month })}
        >
          Aujourd'hui
        </Button>
      </CardContent>
    </Card>
  );
}
