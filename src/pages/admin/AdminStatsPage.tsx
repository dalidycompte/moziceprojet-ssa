import { BarChart3, Eye, Heart, MessageSquare, RefreshCw, Star, TrendingUp, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CountryOptionLabel } from '@/components/common/CountryOptionLabel';
import { StatCard } from '@/components/common/StatCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh';
import { CATEGORY_LABEL } from '@/lib/constants';
import { COUNTRIES, getCountry } from '@/lib/countries';
import { formatCompact, formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { fetchSiteOverview, fetchVisitorCountryStats, type SiteOverview, type VisitorCountryAnalytics } from '@/services/api';

export default function AdminStatsPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<SiteOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [geoStats, setGeoStats] = useState<VisitorCountryAnalytics | null>(null);
  const [geoDays, setGeoDays] = useState(30);
  const [geoCountry, setGeoCountry] = useState('all');
  const [geoLoading, setGeoLoading] = useState(true);
  const [geoError, setGeoError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOverview(await fetchSiteOverview());
    } catch (loadError) {
      setError((loadError as Error).message || 'Le chargement des statistiques a échoué.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadGeo = useCallback(async () => {
    setGeoLoading(true);
    setGeoError(null);
    try {
      setGeoStats(await fetchVisitorCountryStats(geoDays));
    } catch (geoLoadError) {
      setGeoError((geoLoadError as Error).message || 'Statistiques géographiques indisponibles.');
    } finally {
      setGeoLoading(false);
    }
  }, [geoDays]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadGeo();
  }, [loadGeo]);

  // Synchronisation temps réel : chaque clic de visiteur enregistré
  // (vue, appel, WhatsApp) actualise immédiatement les compteurs de
  // cette page, sans rechargement manuel.
  const refreshAll = useCallback(() => {
    void load();
    void loadGeo();
  }, [load, loadGeo]);
  useRealtimeRefresh({
    channelName: `admin-stats-${user?.id ?? 'anon'}`,
    enabledFor: user?.id,
    specs: [
      { table: 'listing_events' },
      { table: 'listings' },
      { table: 'reviews' },
      { table: 'conversations' },
      { table: 'messages' },
      { table: 'payments' },
      { table: 'subscriptions' },
      { table: 'businesses' },
      { table: 'profiles' },
    ],
    onRefresh: refreshAll,
  });

  const maxCategory = overview ? Math.max(...overview.byCategory.map((row) => row.count), 1) : 1;
  const countryRows = useMemo(
    () => (geoStats?.byCountry ?? []).filter((row) => geoCountry === 'all' || row.countryCode === geoCountry),
    [geoCountry, geoStats],
  );
  const geoTotals = useMemo(
    () => countryRows.reduce((total, row) => ({
      visits: total.visits + row.visits,
      registered: total.registered + row.registered,
      anonymous: total.anonymous + row.anonymous,
    }), { visits: 0, registered: 0, anonymous: 0 }),
    [countryRows],
  );
  const dailyRows = useMemo(() => {
    const totals = new Map<string, { visits: number; registered: number; anonymous: number }>();
    (geoStats?.daily ?? [])
      .filter((row) => geoCountry === 'all' || row.countryCode === geoCountry)
      .forEach((row) => {
        const day = totals.get(row.eventDate) ?? { visits: 0, registered: 0, anonymous: 0 };
        day.visits += row.visits;
        day.registered += row.registered;
        day.anonymous += row.anonymous;
        totals.set(row.eventDate, day);
      });
    return [...totals.entries()]
      .map(([date, values]) => ({ date, ...values }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [geoCountry, geoStats]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-balance md:text-2xl">Statistiques du site</h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            Fréquentation, engagement et performance commerciale de la plateforme Mozice.
          </p>
        </div>
        <Button variant="outline" onClick={() => { void load(); void loadGeo(); }} disabled={loading || geoLoading} className="shrink-0 gap-2">
          <RefreshCw className={cn('h-4 w-4', (loading || geoLoading) && 'animate-spin')} />
          Actualiser
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <Skeleton key={index} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      ) : error || !overview ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-pretty">{error ?? 'Statistiques indisponibles.'}</p>
          <Button variant="outline" onClick={() => void load()} className="shrink-0">
            Réessayer
          </Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Utilisateurs" value={overview.users} hint={`${overview.suspendedUsers} suspendu(s)`} icon={Users} tone="primary" />
            <StatCard label="Établissements" value={overview.businesses} hint={`${overview.verifiedBusinesses} vérifiés`} icon={BarChart3} />
            <StatCard label="Annonces publiées" value={overview.publishedListings} hint={`${overview.pendingListings} en attente`} icon={TrendingUp} />
            <StatCard label="Vues cumulées" value={formatCompact(overview.totalViews)} icon={Eye} />
            <StatCard label="Clics WhatsApp" value={formatCompact(overview.whatsappClicks)} icon={MessageSquare} />
            <StatCard label="Avis clients" value={overview.reviews} hint={`${overview.pendingReviews} à modérer`} icon={Star} />
            <StatCard label="Favoris" value={overview.favorites} icon={Heart} />
            <StatCard label="Revenus" value={formatCurrency(overview.revenue)} hint={`${formatCurrency(overview.monthlyRevenue)} ce mois`} icon={TrendingUp} tone="primary" />
          </div>

          <Card className="min-w-0 border-border shadow-card">
            <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <CardTitle className="text-base">Fréquentation par pays · {geoDays} derniers jours</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Comptages agrégés par jour, sans afficher les identifiants des visiteurs.</p>
              </div>
              <div className="grid grid-cols-2 gap-2 md:w-[360px]">
                <Select value={String(geoDays)} onValueChange={(value) => setGeoDays(Number(value))}>
                  <SelectTrigger aria-label="Période des statistiques pays"><SelectValue placeholder="Période" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">7 jours</SelectItem>
                    <SelectItem value="30">30 jours</SelectItem>
                    <SelectItem value="90">90 jours</SelectItem>
                    <SelectItem value="365">365 jours</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={geoCountry} onValueChange={setGeoCountry}>
                  <SelectTrigger aria-label="Filtrer par pays"><SelectValue placeholder="Tous les pays">{geoCountry !== 'all' ? <CountryOptionLabel code={geoCountry} name={getCountry(geoCountry).name} /> : undefined}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les pays</SelectItem>
                    {COUNTRIES.map((country) => <SelectItem key={country.code} value={country.code}><CountryOptionLabel code={country.code} name={country.name} /></SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {geoError ? <p className="text-sm text-destructive">{geoError}</p> : geoLoading ? (
                <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-40 w-full" /></div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'Visites', value: geoTotals.visits },
                      { label: 'Inscrits', value: geoTotals.registered },
                      { label: 'Anonymes', value: geoTotals.anonymous },
                    ].map((item) => (
                      <div key={item.label} className="rounded-lg border border-border p-3">
                        <p className="text-xs text-muted-foreground">{item.label}</p>
                        <p className="mt-1 text-lg font-semibold tabular">{formatCompact(item.value)}</p>
                      </div>
                    ))}
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Résumé par pays</h3>
                    {countryRows.length === 0 ? <p className="text-sm text-muted-foreground">Aucune fréquentation géographique enregistrée sur cette période.</p> : (
                      <div className="w-full max-w-full overflow-x-auto rounded-md border border-border">
                        <table className="w-full min-w-[520px] text-sm">
                          <thead><tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground"><th className="px-4 py-2.5 font-semibold">Pays</th><th className="px-4 py-2.5 font-semibold">Visites</th><th className="px-4 py-2.5 font-semibold">Inscrits</th><th className="px-4 py-2.5 font-semibold">Anonymes</th></tr></thead>
                          <tbody>{countryRows.map((row) => <tr key={row.countryCode} className="border-b border-border last:border-0"><td className="px-4 py-2.5 font-medium">{getCountry(row.countryCode).name}</td><td className="px-4 py-2.5 tabular">{row.visits}</td><td className="px-4 py-2.5 tabular">{row.registered}</td><td className="px-4 py-2.5 tabular">{row.anonymous}</td></tr>)}</tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Ventilation quotidienne</h3>
                    {dailyRows.length === 0 ? <p className="text-sm text-muted-foreground">Aucune donnée quotidienne sur la période sélectionnée.</p> : (
                      <div className="max-h-96 w-full max-w-full overflow-auto rounded-md border border-border">
                        <table className="w-full min-w-[560px] text-sm">
                          <thead className="sticky top-0 bg-muted/95 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-2.5 font-semibold">Date</th><th className="px-4 py-2.5 font-semibold">Pays</th><th className="px-4 py-2.5 font-semibold">Visites</th><th className="px-4 py-2.5 font-semibold">Inscrits</th><th className="px-4 py-2.5 font-semibold">Anonymes</th></tr></thead>
                          <tbody>{dailyRows.map((row) => <tr key={row.date} className="border-t border-border"><td className="px-4 py-2.5 tabular">{row.date}</td><td className="px-4 py-2.5">{geoCountry === 'all' ? 'Tous les pays' : getCountry(geoCountry).name}</td><td className="px-4 py-2.5 tabular">{row.visits}</td><td className="px-4 py-2.5 tabular">{row.registered}</td><td className="px-4 py-2.5 tabular">{row.anonymous}</td></tr>)}</tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="border-border shadow-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Répartition des annonces</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {overview.byCategory.map((row) => (
                  <div key={row.category}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-medium">{CATEGORY_LABEL[row.category]}</span>
                      <span className="shrink-0 tabular text-muted-foreground">{row.count}</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.round((row.count / maxCategory) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="border-border shadow-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Activité de la plateforme</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {[
                  { label: 'Conversations', value: overview.conversations },
                  { label: 'Messages échangés', value: overview.messages },
                  { label: 'Vidéos publiées', value: overview.videos },
                  { label: 'Abonnements actifs', value: overview.activeSubscriptions },
                  { label: 'Essais en cours', value: overview.trialSubscriptions },
                  { label: 'Abonnements expirés', value: overview.expiredSubscriptions },
                  { label: 'Clics téléphone', value: overview.phoneClicks },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2 border-b border-border py-1.5 last:border-0">
                    <span className="min-w-0 truncate text-muted-foreground">{row.label}</span>
                    <span className="shrink-0 font-semibold tabular">{row.value}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0 border-border shadow-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Annonces les plus consultées</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="w-full max-w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-y border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Annonce</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Vues</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.topListings.map((row) => (
                      <tr key={row.id} className="border-b border-border last:border-0">
                        <td className="max-w-md truncate px-4 py-2.5 font-medium">{row.title}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 tabular">{row.views_count}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 tabular">{row.rating_avg.toFixed(1)}/5</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
