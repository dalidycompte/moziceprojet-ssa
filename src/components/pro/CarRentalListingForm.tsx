import { AlertCircle, Car, Fuel } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  FUEL_TYPE_OPTIONS,
  RENTAL_AVAILABILITY_LABEL,
  TRANSMISSION_OPTIONS,
  VEHICLE_AMENITY_OPTIONS,
  VEHICLE_BODY_TYPE_OPTIONS,
  VEHICLE_SERVICE_OPTIONS,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

export interface CarRentalFormState {
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear: string;
  vehicleBodyType: string;
  fuelType: string;
  transmission: string;
  seats: string;
  priceHour: string;
  priceDay: string;
  priceWeek: string;
  withDriver: boolean;
  driverPrice: string;
  rentalAvailability: string;
  amenities: string[];
  services: string[];
  conditions: string;
}

interface CarRentalListingFormProps {
  value: CarRentalFormState;
  currency: string;
  onChange: <K extends keyof CarRentalFormState>(key: K, next: CarRentalFormState[K]) => void;
  errors?: Record<string, string>;
}

const AVAILABILITY_OPTIONS = Object.entries(RENTAL_AVAILABILITY_LABEL);

function ChipGroup({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (option: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => onToggle(option)}
            aria-pressed={active}
            className={cn(
              'rounded-full border px-3 py-1 text-xs transition-colors',
              active
                ? 'border-primary bg-primary/10 font-medium text-primary'
                : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export function CarRentalListingForm({ value, currency, onChange, errors = {} }: CarRentalListingFormProps) {
  const toggleAmenity = (option: string) =>
    onChange(
      'amenities',
      value.amenities.includes(option)
        ? value.amenities.filter((item) => item !== option)
        : [...value.amenities, option],
    );
  const toggleService = (option: string) =>
    onChange(
      'services',
      value.services.includes(option)
        ? value.services.filter((item) => item !== option)
        : [...value.services, option],
    );

  return (
    <div className="space-y-4">
      <Card className="border-border shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Car className="h-4 w-4 text-primary" aria-hidden="true" />
            Identification du véhicule
          </CardTitle>
          <CardDescription className="text-pretty">
            Ces informations apparaissent sur la fiche publique de la voiture et aident les clients à comparer votre
            flotte.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-brand">Marque *</Label>
              <Input
                id="vehicle-brand"
                value={value.vehicleBrand}
                onChange={(event) => onChange('vehicleBrand', event.target.value)}
                placeholder="Ex. Toyota"
                aria-invalid={Boolean(errors.vehicleBrand)}
                className={errors.vehicleBrand ? 'border-destructive' : undefined}
              />
              {errors.vehicleBrand ? <p className="text-xs text-destructive">{errors.vehicleBrand}</p> : null}
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-model">Modèle *</Label>
              <Input
                id="vehicle-model"
                value={value.vehicleModel}
                onChange={(event) => onChange('vehicleModel', event.target.value)}
                placeholder="Ex. Corolla"
                aria-invalid={Boolean(errors.vehicleModel)}
                className={errors.vehicleModel ? 'border-destructive' : undefined}
              />
              {errors.vehicleModel ? <p className="text-xs text-destructive">{errors.vehicleModel}</p> : null}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-year">Année *</Label>
              <Input
                id="vehicle-year"
                type="number"
                min="1950"
                max="2100"
                inputMode="numeric"
                value={value.vehicleYear}
                onChange={(event) => onChange('vehicleYear', event.target.value)}
                placeholder="2022"
                aria-invalid={Boolean(errors.vehicleYear)}
                className={errors.vehicleYear ? 'border-destructive' : undefined}
              />
              {errors.vehicleYear ? <p className="text-xs text-destructive">{errors.vehicleYear}</p> : null}
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-body">Carrosserie</Label>
              <Select
                value={value.vehicleBodyType || 'none'}
                onValueChange={(next) => onChange('vehicleBodyType', next === 'none' ? '' : next)}
              >
                <SelectTrigger id="vehicle-body">
                  <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Non précisée</SelectItem>
                  {VEHICLE_BODY_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-seats">Nombre de places *</Label>
              <Input
                id="vehicle-seats"
                type="number"
                min="1"
                max="60"
                inputMode="numeric"
                value={value.seats}
                onChange={(event) => onChange('seats', event.target.value)}
                placeholder="5"
                aria-invalid={Boolean(errors.seats)}
                className={errors.seats ? 'border-destructive' : undefined}
              />
              {errors.seats ? <p className="text-xs text-destructive">{errors.seats}</p> : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Fuel className="h-4 w-4 text-primary" aria-hidden="true" />
            Moteur, boîte et disponibilité
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-fuel">Type de carburant</Label>
              <Select
                value={value.fuelType || 'none'}
                onValueChange={(next) => onChange('fuelType', next === 'none' ? '' : next)}
              >
                <SelectTrigger id="vehicle-fuel">
                  <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Non précisé</SelectItem>
                  {FUEL_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-transmission">Boîte de vitesse</Label>
              <Select
                value={value.transmission || 'none'}
                onValueChange={(next) => onChange('transmission', next === 'none' ? '' : next)}
              >
                <SelectTrigger id="vehicle-transmission">
                  <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Non précisée</SelectItem>
                  {TRANSMISSION_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-availability">Disponibilité du véhicule</Label>
              <Select
                value={value.rentalAvailability || 'available'}
                onValueChange={(next) => onChange('rentalAvailability', next)}
              >
                <SelectTrigger id="vehicle-availability">
                  <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent>
                  {AVAILABILITY_OPTIONS.map(([optionValue, label]) => (
                    <SelectItem key={optionValue} value={optionValue}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-pretty text-muted-foreground">
                « En location » ou « En maintenance » signale le véhicule comme momentanément indisponible.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Location avec chauffeur</p>
              <p className="text-[11px] text-pretty text-muted-foreground">
                Proposez ce véhicule avec un conducteur, en plus de la location simple.
              </p>
            </div>
            <Switch
              checked={value.withDriver}
              onCheckedChange={(checked) => onChange('withDriver', checked)}
              aria-label="Location avec chauffeur"
            />
          </div>

          {value.withDriver ? (
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-driver-price">Supplément chauffeur par jour ({currency})</Label>
              <Input
                id="vehicle-driver-price"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={value.driverPrice}
                onChange={(event) => onChange('driverPrice', event.target.value)}
                placeholder="0"
              />
              <p className="text-[11px] text-muted-foreground">
                Ce supplément est ajouté aux conditions de location affichées aux clients.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-border shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Tarifs de location</CardTitle>
          <CardDescription className="text-pretty">
            Renseignez au moins un tarif, dans la devise choisie ci-dessus ({currency}).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-price-hour">Prix par heure</Label>
              <Input
                id="vehicle-price-hour"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={value.priceHour}
                onChange={(event) => onChange('priceHour', event.target.value)}
                placeholder="0"
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-price-day">Prix par jour</Label>
              <Input
                id="vehicle-price-day"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={value.priceDay}
                onChange={(event) => onChange('priceDay', event.target.value)}
                placeholder="0"
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="vehicle-price-week">Prix par semaine</Label>
              <Input
                id="vehicle-price-week"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={value.priceWeek}
                onChange={(event) => onChange('priceWeek', event.target.value)}
                placeholder="0"
              />
            </div>
          </div>
          {errors.price ? (
            <p className="flex items-start gap-1.5 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="text-pretty">{errors.price}</span>
            </p>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2 text-xs text-muted-foreground"
            onClick={() => {
              onChange('priceHour', '');
              onChange('priceDay', '');
              onChange('priceWeek', '');
            }}
          >
            Effacer les tarifs de location
          </Button>
        </CardContent>
      </Card>

      <Card className="border-border shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Équipements, services et conditions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Équipements du véhicule</Label>
            <ChipGroup options={VEHICLE_AMENITY_OPTIONS} selected={value.amenities} onToggle={toggleAmenity} />
          </div>
          <div className="space-y-2">
            <Label>Services inclus</Label>
            <ChipGroup options={VEHICLE_SERVICE_OPTIONS} selected={value.services} onToggle={toggleService} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vehicle-conditions">Conditions de location</Label>
            <Textarea
              id="vehicle-conditions"
              value={value.conditions}
              onChange={(event) => onChange('conditions', event.target.value)}
              rows={4}
              placeholder="Ex. Permis de conduire depuis plus de 2 ans, caution de 200 000 XAF, carburant à la charge du locataire, kilométrage inclus."
            />
            <p className="text-[11px] text-pretty text-muted-foreground">
              Âge minimum, permis exigé, caution, carburant, kilométrage et restitution : précisez tout ce qui évite
              les malentendus avec les clients.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
