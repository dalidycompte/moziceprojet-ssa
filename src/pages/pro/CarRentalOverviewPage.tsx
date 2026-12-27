import {
  ArrowRight,
  BellRing,
  CalendarClock,
  Car,
  CircleCheck,
  Cog,
  Eye,
  KeyRound,
  MessageSquare,
  MousePointerClick,
  Plus,
  Star,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { StatCard } from '@/components/common/StatCard';
import { AvailabilityBadge, RentalPriceLine, VehicleSpecs, vehicleTitle } from '@/components/pro/CarRentalSummary';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { LISTING_STATUS_CLASS, LISTING_STATUS_LABEL, RENTAL_AVAILABILITY_LABEL, SUBSCRIPTION_STATUS_LABEL } from '@/lib/constants';
import { getCountry } from '@/lib/countries';
import { daysLeft, formatRelative, formatSubscriptionEnd } from '@/lib/format';
import {
  fetchBusinessStats,
  fetchConversations,
  fetchMessagesForConversations,
  fetchMyBusiness,
  fetchMyListings,
  fetchNotifications,
  fetchSubscriptionWithPlan,
  updateListing,
} from '@/services/api';
import type { Business, BusinessStats, Conversation, Listing, Message, Notification, Subscription } from '@/types/types';

const AVAILABILITY_OPTIONS = Object.entries(RENTAL_AVAILABILITY_LABEL);

function SubscriptionBanner({
  subscription,
  countryCode,
}: {
  subscription: (Subscription & { plan_name: string | null }) | null;
  countryCode?: string | null;
}) {
  const country = getCountry(countryCode);
  const endLabel = (value: string) => formatSubscriptionEnd(value, countryCode, country.name);
  if (!subscription) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-warning/15 p-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-balance">Aucun abonnement actif</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            Choisissez une formule pour rendre vos véhicules visibles publiquement.
          </p>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/pro/subscription">Choisir un abonnement</Link>
        </Button>
      </div>
    );
  }
  const remaining = daysLeft(subscription.expires_at);
  if (subscription.status === 'trial') {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/10 p-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-balance">
            Essai gratuit — {remaining} jour{remaining > 1 ? 's' : ''} restant{remaining > 1 ? 's' : ''}
          </p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            Votre essai se termine le {endLabel(subscription.expires_at)}. Souscrivez pour conserver la visibilité
            de votre flotte.
          </p>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/pro/subscription">Choisir un abonnement</Link>
        </Button>
      </div>
    );
  }
  if (subscription.status === 'active') {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
            <CalendarClock className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-balance">Abonnement {subscription.plan_name ?? 'Mozice Pro'} — actif</p>
            <p className="mt-1 text-xs text-pretty text-muted-foreground">
              Valable jusqu'au {endLabel(subscription.expires_at)} · {remaining} jour{remaining > 1 ? 's' : ''} restant
              {remaining > 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link to="/pro/subscription">Gérer mon abonnement</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-balance">
          Abonnement {SUBSCRIPTION_STATUS_LABEL[subscription.status].toLowerCase()}
        </p>
        <p className="mt-1 text-xs text-pretty text-muted-foreground">
          Vos véhicules sont masqués du public depuis le {endLabel(subscription.expires_at)}. Renouvelez pour les
          réafficher immédiatement.
        </p>
      </div>
      <Button asChild className="shrink-0">
        <Link to="/pro/subscription">Renouveler mon abonnement</Link>
      </Button>
    </div>
  );
}

export default function CarRentalOverviewPage() {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [fleet, setFleet] = useState<Listing[]>([]);
  const [subscription, setSubscription] = useState<(Subscription & { plan_name: string | null }) | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [lastMessages, setLastMessages] = useState<Message[]>([]);
  const [stats, setStats] = useState<BusinessStats | null>(null);
  const [busyAvailabilityId, setBusyAvailabilityId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const biz = await fetchMyBusiness(user.id);
      setBusiness(biz);
      const [listingRows, notificationRows, conversationRows] = await Promise.all([
        fetchMyListings(user.id),
        fetchNotifications(user.id),
        fetchConversations(user.id),
      ]);
      setFleet(Array.isArray(listingRows) ? listingRows : []);
      setNotifications(Array.isArray(notificationRows) ? notificationRows : []);
      const owned = (Array.isArray(conversationRows) ? conversationRows : []).filter((row) => row.owner_id === user.id);
      setConversations(owned);
      if (owned.length) {
        const messages = await fetchMessagesForConversations(owned.map((row) => row.id), 200);
        setLastMessages(Array.isArray(messages) ? messages : []);
      } else {
        setLastMessages([]);
      }
      if (biz) {
        const [sub, statsData] = await Promise.all([fetchSubscriptionWithPlan(biz.id), fetchBusinessStats(biz.id)]);
        setSubscription(sub);
        setStats(statsData);
      } else {
        setSubscription(null);
        setStats(null);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const unreadCount = useMemo(() => notifications.filter((row) => !row.is_read).length, [notifications]);

  const fleetStats = useMemo(() => {
    const published = fleet.filter((vehicle) => vehicle.status === 'published');
    return {
      total: fleet.length,
      published: published.length,
      available: fleet.filter((vehicle) => (vehicle.rental_availability ?? 'available') === 'available').length,
      rented: fleet.filter((vehicle) => vehicle.rental_availability === 'rented').length,
      maintenance: fleet.filter((vehicle) => vehicle.rental_availability === 'maintenance').length,
      onRequest: fleet.filter((vehicle) => vehicle.rental_availability === 'on_request').length,
      withDriver: fleet.filter((vehicle) => vehicle.with_driver).length,
      pending: fleet.filter((vehicle) => vehicle.status === 'pending').length,
    };
  }, [fleet]);

  const lastMessageByConversation = useMemo(() => {
    const map = new Map<string, Message>();
    lastMessages.forEach((message) => {
      if (!map.has(message.conversation_id)) map.set(message.conversation_id, message);
    });
    return map;
  }, [lastMessages]);

  const recentRequests = useMemo(() => conversations.slice(0, 4), [conversations]);
  const recentVehicles = useMemo(() => fleet.slice(0, 5), [fleet]);

  const changeAvailability = async (vehicle: Listing, next: string) => {
    if (next === (vehicle.rental_availability ?? 'available')) return;
    setBusyAvailabilityId(vehicle.id);
    try {
      await updateListing(vehicle.id, { rental_availability: next });
      setFleet((current) =>
        current.map((item) => (item.id === vehicle.id ? { ...item, rental_availability: next } : item)),
      );
      toast.success(`${vehicleTitle(vehicle)} : disponibilité mise à jour (${RENTAL_AVAILABILITY_LABEL[next] ?? next}).`);
    } catch (err) {
      toast.error(`Mise à jour impossible : ${(err as Error).message}`);
    } finally {
      setBusyAvailabilityId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-72 w-full md:col-span-2" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-balance md:text-2xl">Tableau de bord de la flotte</h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            Suivez vos véhicules, leurs tarifs, leur disponibilité et les demandes de location de vos clients.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:flex-row">
          <Button asChild variant="outline">
            <Link to="/pro/subscription">Mon abonnement</Link>
          </Button>
          <Button asChild>
            <Link to="/pro/listings/new">
              <Plus className="mr-2 h-4 w-4" />
              Ajouter un véhicule
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-sm font-medium text-destructive">Impossible de charger votre tableau de bord.</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}

      {!business ? (
        <Card className="border-border shadow-card">
          <CardContent className="flex flex-col items-start gap-4 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/12 text-primary">
              <Car className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-balance">Complétez la fiche de votre agence</h2>
              <p className="mt-1 max-w-xl text-sm text-pretty text-muted-foreground">
                Votre fiche professionnelle n'existe pas encore. Renseignez le nom de votre agence, son adresse et
                vos coordonnées pour commencer à présenter vos véhicules sur Mozice.
              </p>
            </div>
            <Button asChild>
              <Link to="/pro/profile">
                Créer la fiche de mon agence
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <SubscriptionBanner subscription={subscription} countryCode={business?.country_code ?? profile?.country_code} />

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard
              label="Véhicules en flotte"
              value={fleetStats.total}
              hint={`${fleetStats.published} publié(s) · ${fleetStats.pending} en validation`}
              icon={Car}
              tone="primary"
            />
            <StatCard
              label="Disponibles à la location"
              value={fleetStats.available}
              hint={`${fleetStats.rented} en location · ${fleetStats.onRequest} sur demande`}
              icon={KeyRound}
            />
            <StatCard
              label="En maintenance"
              value={fleetStats.maintenance}
              hint={`${fleetStats.withDriver} véhicule(s) avec chauffeur`}
              icon={Wrench}
              tone="warning"
            />
            <StatCard
              label="Note moyenne"
              value={stats && stats.ratingAvg > 0 ? `${stats.ratingAvg.toFixed(1)}/5` : '—'}
              hint={`${stats?.reviews ?? 0} avis clients`}
              icon={Star}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Vues des véhicules" value={stats?.listingViews ?? 0} hint="30 derniers jours" icon={Eye} />
            <StatCard label="Demandes reçues" value={stats?.messages ?? 0} hint="Conversations clients" icon={MessageSquare} />
            <StatCard label="Clics WhatsApp" value={stats?.whatsappClicks ?? 0} hint="30 derniers jours" icon={MousePointerClick} tone="warning" />
            <StatCard
              label="Disponibilité immédiate"
              value={`${fleetStats.available}/${fleetStats.total}`}
              hint="Véhicules prêts à partir"
              icon={CircleCheck}
            />
          </div>

          {(fleetStats.rented > 0 || fleetStats.maintenance > 0 || fleetStats.onRequest > 0) && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground shadow-card">
              <Cog className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="font-medium text-foreground">État de la flotte :</span>
              <span>{fleetStats.available} disponible(s)</span>·<span>{fleetStats.rented} en location</span>·
              <span>{fleetStats.maintenance} en maintenance</span>·<span>{fleetStats.onRequest} sur demande</span>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="min-w-0 border-border shadow-card md:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-3">
                <CardTitle className="min-w-0 text-base">Véhicules récents</CardTitle>
                <Button asChild variant="ghost" size="sm" className="shrink-0">
                  <Link to="/pro/listings">
                    Gérer la flotte
                    <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0 pb-2">
                {recentVehicles.length === 0 ? (
                  <div className="px-4 pb-4">
                    <EmptyState
                      title="Aucun véhicule pour le moment"
                      description="Ajoutez votre premier véhicule pour apparaître dans les résultats de location."
                      icon={Car}
                      action={
                        <Button asChild size="sm">
                          <Link to="/pro/listings/new">Ajouter un véhicule</Link>
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <div className="min-w-0 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-y border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                          <th className="whitespace-nowrap px-4 py-2 font-medium">Véhicule</th>
                          <th className="whitespace-nowrap px-4 py-2 font-medium">Disponibilité</th>
                          <th className="whitespace-nowrap px-4 py-2 font-medium">Tarifs</th>
                          <th className="whitespace-nowrap px-4 py-2 font-medium">Publication</th>
                          <th className="whitespace-nowrap px-4 py-2 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentVehicles.map((vehicle) => (
                          <tr key={vehicle.id} className="border-b border-border last:border-0">
                            <td className="max-w-[240px] px-4 py-3">
                              <Link
                                to={`/pro/listings/${vehicle.id}/edit`}
                                className="block truncate font-medium hover:text-primary"
                              >
                                {vehicleTitle(vehicle)}
                              </Link>
                              <div className="mt-1">
                                <VehicleSpecs listing={vehicle} compact />
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex flex-col items-start gap-1.5">
                                <AvailabilityBadge availability={vehicle.rental_availability} />
                                <Select
                                  value={vehicle.rental_availability ?? 'available'}
                                  onValueChange={(next) => void changeAvailability(vehicle, next)}
                                  disabled={busyAvailabilityId === vehicle.id}
                                >
                                  <SelectTrigger className="h-8 w-[150px] text-xs" aria-label={`Disponibilité de ${vehicleTitle(vehicle)}`}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {AVAILABILITY_OPTIONS.map(([optionValue, label]) => (
                                      <SelectItem key={optionValue} value={optionValue}>
                                        {label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs">
                              <RentalPriceLine listing={vehicle} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <Badge className={LISTING_STATUS_CLASS[vehicle.status]}>
                                {LISTING_STATUS_LABEL[vehicle.status]}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <Button asChild variant="ghost" size="sm">
                                <Link to={`/pro/listings/${vehicle.id}/edit`}>Modifier</Link>
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="min-w-0 space-y-4">
              <Card className="min-w-0 border-border shadow-card">
                <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-3">
                  <CardTitle className="min-w-0 text-base">Demandes de location</CardTitle>
                  <Button asChild variant="ghost" size="sm" className="shrink-0">
                    <Link to="/pro/messages">Ouvrir</Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {recentRequests.length === 0 ? (
                    <p className="text-xs text-pretty text-muted-foreground">
                      Aucune demande pour l'instant. Les demandes de location de vos clients apparaîtront ici.
                    </p>
                  ) : (
                    recentRequests.map((conversation) => {
                      const last = lastMessageByConversation.get(conversation.id);
                      const excerpt = last?.body?.trim()
                        ? last.body
                        : last?.image_url
                          ? 'Photo envoyée'
                          : 'Nouvelle demande';
                      return (
                        <Link
                          key={conversation.id}
                          to="/pro/messages"
                          className="flex items-start gap-3 rounded-md p-2 transition-colors hover:bg-accent"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase">
                            {conversation.client_name.slice(0, 2)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="truncate text-sm font-medium">{conversation.client_name}</p>
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {formatRelative(last?.created_at ?? conversation.last_message_at)}
                              </span>
                            </div>
                            <p className="truncate text-xs text-muted-foreground">{excerpt}</p>
                          </div>
                        </Link>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              <Card className="min-w-0 border-border shadow-card">
                <CardContent className="flex items-center gap-3 p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <BellRing className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {unreadCount > 0 ? `${unreadCount} notification(s) non lue(s)` : 'Aucune notification non lue'}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">Demandes, avis et alertes de votre agence.</p>
                  </div>
                  <Button asChild variant="ghost" size="sm" className="shrink-0">
                    <Link to="/pro/notifications">Voir</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
