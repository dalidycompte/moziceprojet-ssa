import { Calendar, Car, Cog, Fuel, UserCheck, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { RENTAL_AVAILABILITY_CLASS, RENTAL_AVAILABILITY_LABEL } from '@/lib/constants';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Listing } from '@/types/types';

export function vehicleTitle(listing: Listing): string {
  const name = [listing.vehicle_brand, listing.vehicle_model].filter(Boolean).join(' ');
  return name || listing.title;
}

export function AvailabilityBadge({ availability, className }: { availability: string | null; className?: string }) {
  const key = availability ?? 'available';
  return (
    <Badge className={cn(RENTAL_AVAILABILITY_CLASS[key] ?? RENTAL_AVAILABILITY_CLASS.available, className)}>
      {RENTAL_AVAILABILITY_LABEL[key] ?? 'Disponible'}
    </Badge>
  );
}

export function VehicleSpecs({ listing, compact = false }: { listing: Listing; compact?: boolean }) {
  const items = [
    listing.vehicle_year ? { icon: Calendar, label: String(listing.vehicle_year) } : null,
    listing.vehicle_body_type ? { icon: Car, label: listing.vehicle_body_type } : null,
    listing.seats ? { icon: Users, label: `${listing.seats} places` } : null,
    listing.fuel_type ? { icon: Fuel, label: listing.fuel_type } : null,
    listing.transmission ? { icon: Cog, label: listing.transmission } : null,
    listing.with_driver ? { icon: UserCheck, label: 'Avec chauffeur' } : null,
  ].filter(Boolean) as { icon: typeof Car; label: string }[];

  if (items.length === 0) return null;

  return (
    <div className={cn('flex flex-wrap gap-x-3 gap-y-1.5 text-muted-foreground', compact ? 'text-[11px]' : 'text-xs')}>
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          <item.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{item.label}</span>
        </span>
      ))}
    </div>
  );
}

export function RentalPriceLine({ listing }: { listing: Listing }) {
  const parts: string[] = [];
  if (listing.price_hour) parts.push(`${formatCurrency(listing.price_hour, listing.currency)} / heure`);
  if (listing.price_day) parts.push(`${formatCurrency(listing.price_day, listing.currency)} / jour`);
  if (listing.price_week) parts.push(`${formatCurrency(listing.price_week, listing.currency)} / semaine`);
  if (parts.length === 0) return <span className="text-muted-foreground">Tarif à confirmer</span>;
  return (
    <span className="tabular">
      {parts.map((part, index) => (
        <span key={part}>
          {index > 0 ? <span className="text-muted-foreground"> · </span> : null}
          <span className={index === 0 ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{part}</span>
        </span>
      ))}
    </span>
  );
}
