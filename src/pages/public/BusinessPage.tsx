import {
  BadgeCheck,
  Building2,
  ChevronRight,
  Clock,
  MapPin,
  MessageSquare,
  Phone,
  Star,
  Store,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useFavoriteToggle } from '@/lib/favorites';
import { EmptyState } from '@/components/common/EmptyState';
import PageMeta from '@/components/common/PageMeta';
import { WhatsAppIcon } from '@/components/common/WhatsAppIcon';
import { ListingCard } from '@/components/public/ListingCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { CATEGORY_LABEL } from '@/lib/constants';
import { mapsEmbedUrl } from '@/lib/format';
import { type BusinessPublicProfile, fetchBusinessPublicProfile } from '@/services/api';
import type { ListingCardData } from '@/types/types';

export default function BusinessPage() {
  const { isFavorite, toggleFavorite } = useFavoriteToggle();
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<BusinessPublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const data = await fetchBusinessPublicProfile(id);
      if (!data) {
        setNotFound(true);
        return;
      }
      setProfile(data);
    } catch (loadError) {
      setError((loadError as Error).message || 'Le chargement de l’établissement a échoué.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 md:px-6 md:py-8">
        <Skeleton className="aspect-[16/10] w-full rounded-lg md:aspect-[21/9]" />
        <div className="grid gap-4 md:grid-cols-[1fr_320px]">
          <Skeleton className="h-48 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 md:px-6">
        <EmptyState
          title="Établissement introuvable"
          description="Cette fiche n’existe pas ou n’est plus visible sur la plateforme."
          icon={Store}
          action={
            <Button asChild>
              <Link to="/">Retour à l’accueil</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 md:px-6">
        <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-pretty">{error ?? 'Établissement indisponible.'}</p>
          <Button variant="outline" onClick={() => void load()} className="shrink-0">
            Réessayer
          </Button>
        </div>
      </div>
    );
  }

  const { business, listings, reviewCount, ratingAvg } = profile;
  const categoryLabel = CATEGORY_LABEL[business.account_type];
  const location = [business.district, business.city].filter(Boolean).join(', ');
  const address = business.address ?? [business.street, business.district, business.city].filter(Boolean).join(', ');
  const hasCoords = business.latitude !== null && business.longitude !== null;
  const mapSrc = hasCoords
    ? mapsEmbedUrl(business.latitude as number, business.longitude as number, business.name)
    : null;
  const description =
    business.description?.trim() ||
    `${business.name} vous accueille à ${location || 'Pointe-Noire'}. Découvrez ses annonces et contactez directement l’établissement.`;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <PageMeta
        title={`${business.name} — ${categoryLabel}${location ? ` à ${location}` : ''} | Mozice`}
        description={description.replace(/\s+/g, ' ').slice(0, 155)}
      />

      <nav aria-label="Fil d’Ariane" className="mb-4 flex items-center gap-1 overflow-x-auto text-xs text-muted-foreground">
        <Link to="/" className="whitespace-nowrap hover:text-foreground">
          Accueil
        </Link>
        <ChevronRight className="h-3 w-3 shrink-0" />
        <Link to={`/${business.account_type === 'hotel' ? 'hotels' : business.account_type === 'apartment' ? 'apartments' : business.account_type === 'restaurant' ? 'restaurants' : 'cars'}`} className="whitespace-nowrap hover:text-foreground">
          {categoryLabel}
        </Link>
        <ChevronRight className="h-3 w-3 shrink-0" />
        <span className="truncate font-medium text-foreground">{business.name}</span>
      </nav>

      <section className="relative overflow-hidden rounded-lg border border-border shadow-card">
        <div className="aspect-[16/10] w-full md:aspect-[21/9]">
          {business.banner_url ? (
            <img
              src={business.banner_url}
              alt={`Présentation de ${business.name}`}
              width={1600}
              height={900}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-primary/25 via-muted to-accent/25" />
          )}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4 md:gap-4 md:p-6">
          {business.logo_url ? (
            <img
              src={business.logo_url}
              alt={business.name}
              width={160}
              height={160}
              className="h-16 w-16 shrink-0 rounded-full border-2 border-white/80 object-cover shadow-lg md:h-20 md:w-20"
            />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-primary text-xl font-bold text-primary-foreground shadow-lg md:h-20 md:w-20 md:text-2xl">
              {business.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-balance text-xl font-bold text-white md:text-3xl">{business.name}</h1>
              {business.is_verified && (
                <Badge className="gap-1 bg-white/15 text-white backdrop-blur">
                  <BadgeCheck className="h-3 w-3" />
                  Vérifié
                </Badge>
              )}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/85 md:text-sm">
              <span>{categoryLabel}</span>
              {location && (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {location}
                  </span>
                </>
              )}
              {reviewCount > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3 w-3 fill-warning text-warning" />
                    {ratingAvg.toFixed(1)} ({reviewCount} avis)
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Card className="border-border shadow-card">
            <CardHeader className="pb-2">
              <CardTitle role="heading" aria-level={2} className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-primary" />
                À propos de l’établissement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-line text-pretty text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
            </CardContent>
          </Card>

          <Card className="border-border shadow-card">
            <CardHeader className="pb-2">
              <CardTitle role="heading" aria-level={2} className="text-base">Informations essentielles</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-2">
                <Store className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Type d’établissement</p>
                  <p className="font-medium">{categoryLabel}</p>
                </div>
              </div>
              {address && (
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Adresse</p>
                    <p className="text-pretty font-medium">{address}</p>
                  </div>
                </div>
              )}
              {business.opening_hours && (
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Horaires</p>
                    <p className="text-pretty font-medium">{business.opening_hours}</p>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Annonces en ligne</p>
                  <p className="font-medium">{listings.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {mapSrc && (
            <Card className="overflow-hidden border-border shadow-card">
              <CardHeader className="pb-2">
                <CardTitle role="heading" aria-level={2} className="text-base">Localisation</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="aspect-[4/3] w-full md:aspect-video">
                  <iframe
                    title={`Carte de ${business.name}`}
                    src={mapSrc}
                    className="h-full w-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    allowFullScreen
                  />
                </div>
              </CardContent>
            </Card>
          )}

          <section>
            <div id="annonces" className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-balance">Ses annonces</h2>
                <span className="text-xs text-muted-foreground">{listings.length} annonce(s) publiées par cet établissement</span>
              </div>
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <a href="#annonces">Plus d’annonces</a>
              </Button>
            </div>
            {listings.length === 0 ? (
              <EmptyState
                title="Aucune annonce publiée"
                description="Cet établissement n’a pas encore d’annonce visible."
                icon={Store}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {listings.map((listing) => (
                  <ListingCard
                    key={listing.id}
                    listing={listing as unknown as ListingCardData}
                    isFavorite={isFavorite(listing.id)}
                    onToggleFavorite={(item) => toggleFavorite(item.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card className="border-border shadow-card">
            <CardHeader className="pb-2">
              <CardTitle role="heading" aria-level={2} className="text-base">Contacter l’établissement</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {business.phone && (
                <Button asChild className="min-h-12 w-full gap-2">
                  <a href={`tel:${business.phone.replace(/\s+/g, '')}`}>
                    <Phone className="h-4 w-4" />
                    {business.phone}
                  </a>
                </Button>
              )}
              {business.whatsapp && (
                <Button asChild variant="outline" className="min-h-12 w-full gap-2">
                  <a
                    href={`https://wa.me/${business.whatsapp.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <WhatsAppIcon className="h-4 w-4" />
                    WhatsApp
                  </a>
                </Button>
              )}
              {business.maps_url && (
                <Button asChild variant="outline" className="min-h-12 w-full gap-2">
                  <a href={/^https?:\/\//i.test(business.maps_url) ? business.maps_url : undefined} target="_blank" rel="noopener noreferrer">
                    <MapPin className="h-4 w-4" />
                    Voir sur Google Maps
                  </a>
                </Button>
              )}
              {!business.phone && !business.whatsapp && (
                <p className="rounded-md bg-muted px-3 py-2 text-xs text-pretty text-muted-foreground">
                  Cet établissement n’a pas publié de numéro. Contactez-le depuis l’une de ses annonces.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-border shadow-card">
            <CardHeader className="pb-2">
              <CardTitle role="heading" aria-level={2} className="text-base">En bref</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Annonces</span>
                <span className="font-semibold tabular">{listings.length}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Avis clients</span>
                <span className="font-semibold tabular">{reviewCount}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Note moyenne</span>
                <span className="inline-flex items-center gap-1 font-semibold tabular">
                  <Star className="h-3.5 w-3.5 fill-warning text-warning" />
                  {reviewCount > 0 ? ratingAvg.toFixed(1) : '—'}
                </span>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
