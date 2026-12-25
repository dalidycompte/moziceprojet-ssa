import { AlertCircle, Car, Check, Fuel, Plus, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FUEL_TYPE_OPTIONS,
  RENTAL_ACCESS_CONDITION_OPTIONS,
  RENTAL_AVAILABILITY_LABEL,
  TRANSMISSION_OPTIONS,
  VEHICLE_AMENITY_OPTIONS,
  VEHICLE_BODY_TYPE_OPTIONS,
  VEHICLE_BRAND_OPTIONS,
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

  const conditionLines = value.conditions
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const selectedAccessConditions = RENTAL_ACCESS_CONDITION_OPTIONS.filter((option) => conditionLines.includes(option));
  const customConditions = conditionLines.filter((line) => !RENTAL_ACCESS_CONDITION_OPTIONS.includes(line));

  const syncConditions = (access: string[], custom: string[]) =>
    onChange('conditions', [...access, ...custom].join('\n'));

  const toggleAccessCondition = (option: string) => {
    const next = selectedAccessConditions.includes(option)
      ? selectedAccessConditions.filter((item) => item !== option)
      : [...selectedAccessConditions, option];
    syncConditions(
      RENTAL_ACCESS_CONDITION_OPTIONS.filter((item) => next.includes(item)),
      customConditions,
    );
  };

  const selectAllAccessConditions = () => syncConditions([...RENTAL_ACCESS_CONDITION_OPTIONS], customConditions);

  const updateCustomCondition = (index: number, next: string) => {
    syncConditions(
      selectedAccessConditions,
      customConditions.map((line, position) => (position === index ? next : line)),
    );
  };

  const addCustomCondition = () => syncConditions(selectedAccessConditions, [...customConditions, '']);

  const removeCustomCondition = (index: number) =>
    syncConditions(
      selectedAccessConditions,
      customConditions.filter((_, position) => position !== index),
    );

  const [customBrand, setCustomBrand] = useState('');
  const brandFromList = VEHICLE_BRAND_OPTIONS.includes(value.vehicleBrand);
  const brandSelectValue = !value.vehicleBrand ? 'none' : brandFromList ? value.vehicleBrand : '__custom__';

  useEffect(() => {
    if (value.vehicleBrand && !brandFromList) setCustomBrand(value.vehicleBrand);
  }, [value.vehicleBrand, brandFromList]);

  const handleBrandSelect = (next: string) => {
    if (next === 'none') {
      setCustomBrand('');
      onChange('vehicleBrand', '');
    } else if (next === '__custom__') {
      setCustomBrand('');
      onChange('vehicleBrand', '');
    } else {
      setCustomBrand('');
      onChange('vehicleBrand', next);
    }
  };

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
              <Select value={brandSelectValue} onValueChange={handleBrandSelect}>
                <SelectTrigger id="vehicle-brand" className={errors.vehicleBrand ? 'border-destructive' : undefined}>
                  <SelectValue placeholder="Choisir une marque" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Choisir une marque</SelectItem>
                  {VEHICLE_BRAND_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Autre marque (saisir moi-même)</SelectItem>
                </SelectContent>
              </Select>
              {brandSelectValue === '__custom__' && (
                <div className="space-y-1.5">
                  <Input
                    value={customBrand}
                    onChange={(event) => {
                      setCustomBrand(event.target.value);
                      onChange('vehicleBrand', event.target.value);
                    }}
                    placeholder="Ex. Marque de votre véhicule"
                    aria-label="Saisir la marque du véhicule"
                    aria-invalid={Boolean(errors.vehicleBrand)}
                    className={errors.vehicleBrand ? 'border-destructive' : undefined}
                    autoFocus
                  />
                  <p className="text-[11px] text-pretty text-muted-foreground">
                    La marque ne figure pas dans la liste ? Saisissez-la ici.
                  </p>
                </div>
              )}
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
          <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  Conditions d’accès à la location
                </p>
                <p className="mt-1 text-[11px] text-pretty text-muted-foreground">
                  Cochez les conditions proposées, puis ajoutez les vôtres si nécessaire. Elles seront affichées sur
                  la fiche publique du véhicule.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5"
                onClick={selectAllAccessConditions}
                disabled={selectedAccessConditions.length === RENTAL_ACCESS_CONDITION_OPTIONS.length}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Tout sélectionner
              </Button>
            </div>

            <div className="space-y-2">
              {RENTAL_ACCESS_CONDITION_OPTIONS.map((option) => {
                const checked = selectedAccessConditions.includes(option);
                const id = `access-condition-${RENTAL_ACCESS_CONDITION_OPTIONS.indexOf(option)}`;
                return (
                  <div
                    key={option}
                    className={cn(
                      'flex items-start gap-2.5 rounded-md border p-2.5 transition-colors',
                      checked ? 'border-primary/40 bg-primary/5' : 'border-border bg-card',
                    )}
                  >
                    <Checkbox
                      id={id}
                      checked={checked}
                      onCheckedChange={() => toggleAccessCondition(option)}
                      className="mt-0.5 shrink-0"
                      aria-label={option}
                    />
                    <Label htmlFor={id} className="cursor-pointer text-xs font-normal leading-relaxed text-pretty">
                      {option}
                    </Label>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Conditions personnalisées de l’agence</p>
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={addCustomCondition}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Ajouter une condition
                </Button>
              </div>
              {customConditions.length === 0 ? (
                <p className="text-[11px] text-pretty text-muted-foreground">
                  Aucune condition personnalisée. Ex. caution demandée, carburant à la charge du locataire,
                  kilométrage inclus, restitution au point de prise en charge.
                </p>
              ) : (
                <div className="space-y-2">
                  {customConditions.map((line, index) => (
                    <div key={index} className="flex items-start gap-2">
                      <Textarea
                        value={line}
                        onChange={(event) => updateCustomCondition(index, event.target.value)}
                        rows={2}
                        aria-label={`Condition personnalisée ${index + 1}`}
                        placeholder="Ex. Une caution de 200 000 XAF est demandée au départ."
                        className="min-w-0 flex-1"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="mt-1 shrink-0 text-destructive hover:text-destructive"
                        onClick={() => removeCustomCondition(index)}
                        aria-label={`Retirer la condition personnalisée ${index + 1}`}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[11px] text-pretty text-muted-foreground">
              {selectedAccessConditions.length} condition(s) d’accès proposée(s) sélectionnée(s)
              {customConditions.length > 0 ? ` · ${customConditions.length} condition(s) personnalisée(s)` : ''}.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
