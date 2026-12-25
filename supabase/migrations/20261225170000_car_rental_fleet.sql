-- Espace flotte dédié aux agences de location de voitures (compte car_rental).
-- Migration additive uniquement : aucune colonne existante n'est modifiée ni supprimée,
-- les comptes hôtel / appartement / restaurant restent inchangés.

alter table public.listings
  add column if not exists fuel_type text,
  add column if not exists vehicle_body_type text,
  add column if not exists rental_availability text not null default 'available';

-- Disponibilité de location : disponible, en location, en maintenance, ou à confirmer.
alter table public.listings
  drop constraint if exists listings_rental_availability_check;

alter table public.listings
  add constraint listings_rental_availability_check
  check (rental_availability in ('available', 'rented', 'maintenance', 'on_request'));

-- Carburant et carrosserie ne concernent que les véhicules.
alter table public.listings
  drop constraint if exists listings_vehicle_fields_check;

alter table public.listings
  add constraint listings_vehicle_fields_check
  check (
    category = 'car_rental'
    or (fuel_type is null and vehicle_body_type is null)
  );

-- Les prix de location doivent rester positifs lorsqu'ils sont renseignés.
alter table public.listings
  drop constraint if exists listings_rental_prices_check;

alter table public.listings
  add constraint listings_rental_prices_check
  check (
    (price_hour is null or price_hour > 0)
    and (price_day is null or price_day > 0)
    and (price_week is null or price_week > 0)
  );

create index if not exists listings_car_rental_availability_idx
  on public.listings (rental_availability)
  where category = 'car_rental';
