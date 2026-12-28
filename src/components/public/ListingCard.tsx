import { BadgeCheck, Cog, Fuel, Heart, MapPin, Star, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { listingCategoryLabel, RENTAL_AVAILABILITY_CLASS, RENTAL_AVAILABILITY_LABEL } from '@/lib/constants';
import { formatCurrency, primaryPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { trackListingEvent } from '@/services/api';
import type { ListingCardData } from '@/types/types';

interface ListingCardProps {
  listing: ListingCardData;
  isFavorite?: boolean;
  onToggleFavorite?: (listing: ListingCardData) => void;
  className?: string;
}

export function ListingCard({ listing, isFavorite, onToggleFavorite, className }: ListingCardProps) {
  // Chaque clic d'un visiteur sur cette annonce (depuis l'accueil, la
  // recherche, les favoris ou la page d'un établissement) est enregistré
  // une seule fois côté serveur, avec sa date et son heure, puis diffusé
  // en temps réel aux tableaux de bord du propriétaire et de l'admin.
  const trackClick = () => void trackListingEvent(listing.id, 'listing_view');

  const isCarRental = listing.category === 'car_rental';
  const rentalPrice = isCarRental
    ? listing.price_day
      ? { amount: listing.price_day, unit: '/ jour' }
      : listing.price_hour
        ? { amount: listing.price_hour, unit: '/ heure' }
        : listing.price_week
          ? { amount: listing.price_week, unit: '/ semaine' }
          : { amount: null as number | null, unit: '' }
    : null;
  const price = rentalPrice ?? primaryPrice(listing);
  const meta =
    listing.category === 'car_rental'
      ? [listing.vehicle_brand, listing.vehicle_model, listing.vehicle_year].filter(Boolean).join(' ')
      : listing.category === 'apartment'
        ? [listing.bedrooms ? `${listing.bedrooms} ch.` : null, listing.bathrooms ? `${listing.bathrooms} sdb` : null]
            .filter(Boolean)
            .join(' · ')
        : listing.category === 'restaurant'
          ? listing.seats
            ? `${listing.seats} couverts`
            : 'Menu disponible'
          : listing.bedrooms
            ? `${listing.bedrooms} chambre(s)`
            : 'Chambre';

  return (
    <article
      className={cn(
        'card-rule group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card shadow-card transition-shadow hover:shadow-hover',
        className,
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        <Link to={`/listing/${listing.id}`} onClick={trackClick} className="block h-full w-full">
          {listing.image_url ? (
            <img loading="lazy" decoding="async"
              src={listing.image_url}
              alt={listing.title}
              width={640}
              height={480}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
              Photo à venir
            </div>
          )}
        </Link>
        <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
          <Badge className="rounded-md bg-card/95 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur">
            {listingCategoryLabel(listing.category, listing.apartment_variant, listing.restaurant_variant, listing.simple_property_type)}
          </Badge>
        </div>
        {price.amount !== null && (
          <span className="absolute right-2 top-2 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground shadow-sm">
            {formatCurrency(price.amount, listing.currency)}
            <span className="font-normal opacity-80"> {price.unit}</span>
          </span>
        )}
        {onToggleFavorite && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            onClick={() => onToggleFavorite(listing)}
            aria-pressed={Boolean(isFavorite)}
            className={cn(
              'absolute bottom-2 right-2 h-10 w-10 rounded-full border bg-card/95 shadow-sm backdrop-blur transition-colors hover:bg-card',
              isFavorite ? 'border-destructive/30 text-destructive' : 'border-border text-foreground/70 hover:text-foreground',
            )}
          >
            <Heart className={cn('h-[18px] w-[18px]', isFavorite && 'fill-destructive text-destructive')} />
          </Button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start gap-1.5">
          <Link to={`/listing/${listing.id}`} onClick={trackClick} className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-balance hover:text-primary">
              {listing.title}
            </h3>
          </Link>
          {listing.is_verified && <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" role="img" aria-label="Vérifié" />}
        </div>

        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Star className="h-3.5 w-3.5 fill-warning text-warning" />
          <span className="font-medium text-foreground">{listing.rating_avg.toFixed(1)}</span>
          <span>({listing.reviews_count} avis)</span>
        </div>

        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {[listing.district, listing.city].filter(Boolean).join(', ') || 'Localisation à confirmer'}
          </span>
        </div>

        {isCarRental ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {listing.seats ? (
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {listing.seats} places
              </span>
            ) : null}
            {listing.fuel_type ? (
              <span className="inline-flex items-center gap-1">
                <Fuel className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {listing.fuel_type}
              </span>
            ) : null}
            {listing.transmission ? (
              <span className="inline-flex items-center gap-1">
                <Cog className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {listing.transmission}
              </span>
            ) : null}
            {!listing.seats && !listing.fuel_type && !listing.transmission ? (
              <span className="truncate">{meta || 'Véhicule à confirmer'}</span>
            ) : null}
          </div>
        ) : (
          <p className="truncate text-xs text-muted-foreground">{meta || listing.business_name || '—'}</p>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2.5">
          <span className="truncate text-xs text-muted-foreground">{listing.business_name ?? 'Mozice'}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {isCarRental && (
              <Badge
                className={cn(
                  'rounded-md text-[10px] font-semibold',
                  RENTAL_AVAILABILITY_CLASS[listing.rental_availability] ?? RENTAL_AVAILABILITY_CLASS.available,
                )}
              >
                {RENTAL_AVAILABILITY_LABEL[listing.rental_availability] ?? 'Disponible'}
              </Badge>
            )}
            <Button asChild size="sm" variant="secondary">
              <Link to={`/listing/${listing.id}`} onClick={trackClick}>
                {isCarRental ? 'Louer' : 'Détails'}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
