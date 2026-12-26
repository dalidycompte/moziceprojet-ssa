import { Car, Crosshair, ExternalLink, Loader2, MapPin, Navigation, Radar, Save } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { AvailabilityBadge, vehicleTitle } from '@/components/pro/CarRentalSummary';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useGeolocation } from '@/hooks/use-geolocation';
import { directionsUrl, mapsEmbedUrl } from '@/lib/format';
import { fetchMyListings, updateListing } from '@/services/api';
import type { Listing } from '@/types/types';

const MANUAL_OPTION = '__manual__';
const STORAGE_PREFIX = 'mozice:vehicle-tracking:';

interface StoredPosition {
  latitude: number;
  longitude: number;
  updatedAt: number;
}

function readStoredPosition(userId: string, listingId: string): StoredPosition | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + userId + ':' + listingId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPosition;
    return typeof parsed?.latitude === 'number' && typeof parsed?.longitude === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

function storePosition(userId: string, listingId: string, position: StoredPosition) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + userId + ':' + listingId, JSON.stringify(position));
  } catch {
    // Stockage local indisponible : la position reste affichée à l'écran.
  }
}

function parseCoordinate(value: string): number | null {
  const normalized = value.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function CarRentalTrackingPage() {
  const { user, profile } = useAuth();
  const geo = useGeolocation();
  const [vehicles, setVehicles] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(MANUAL_OPTION);
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [target, setTarget] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [coordError, setCoordError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchMyListings(user.id);
      const fleet = (Array.isArray(rows) ? rows : []).filter((item) => item.category === 'car_rental');
      setVehicles(fleet);
      const first = fleet[0];
      if (first) {
        setSelectedId(first.id);
        if (first.latitude !== null && first.longitude !== null) {
          setTarget({ lat: first.latitude, lng: first.longitude, label: vehicleTitle(first) });
          setLatitudeInput(String(first.latitude));
          setLongitudeInput(String(first.longitude));
        } else {
          const stored = readStoredPosition(user.id, first.id);
          if (stored) {
            setTarget({ lat: stored.latitude, lng: stored.longitude, label: vehicleTitle(first) });
            setLatitudeInput(String(stored.latitude));
            setLongitudeInput(String(stored.longitude));
          }
        }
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

  const selectedVehicle = useMemo(
    () => vehicles.find((vehicle) => vehicle.id === selectedId) ?? null,
    [vehicles, selectedId],
  );

  const selectVehicle = (nextId: string) => {
    setSelectedId(nextId);
    setCoordError(null);
    if (nextId === MANUAL_OPTION || !user) {
      setTarget(null);
      setLatitudeInput('');
      setLongitudeInput('');
      return;
    }
    const vehicle = vehicles.find((item) => item.id === nextId);
    if (!vehicle) return;
    if (vehicle.latitude !== null && vehicle.longitude !== null) {
      setTarget({ lat: vehicle.latitude, lng: vehicle.longitude, label: vehicleTitle(vehicle) });
      setLatitudeInput(String(vehicle.latitude));
      setLongitudeInput(String(vehicle.longitude));
      return;
    }
    const stored = readStoredPosition(user.id, vehicle.id);
    if (stored) {
      setTarget({ lat: stored.latitude, lng: stored.longitude, label: vehicleTitle(vehicle) });
      setLatitudeInput(String(stored.latitude));
      setLongitudeInput(String(stored.longitude));
    } else {
      setTarget(null);
      setLatitudeInput('');
      setLongitudeInput('');
    }
  };

  const locate = () => {
    const lat = parseCoordinate(latitudeInput);
    const lng = parseCoordinate(longitudeInput);
    if (lat === null || lng === null) {
      setCoordError('Saisissez une latitude et une longitude valides (ex. -4.2634 et 15.2429).');
      return;
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setCoordError('Coordonnées hors limites : latitude entre -90 et 90, longitude entre -180 et 180.');
      return;
    }
    setCoordError(null);
    const label =
      selectedId === MANUAL_OPTION
        ? 'Véhicule'
        : (vehicles.find((item) => item.id === selectedId)
          ? vehicleTitle(vehicles.find((item) => item.id === selectedId) as Listing)
          : 'Véhicule');
    setTarget({ lat, lng, label });
    if (user && selectedId !== MANUAL_OPTION) {
      storePosition(user.id, selectedId, { latitude: lat, longitude: lng, updatedAt: Date.now() });
    }
    toast.success('Position du véhicule affichée sur la carte.');
  };

  const useMyPosition = () => {
    if (!geo.position) {
      geo.request();
      toast.info('Autorisez la géolocalisation, puis cliquez à nouveau sur « Utiliser ma position ».');
      return;
    }
    setLatitudeInput(String(geo.position.latitude));
    setLongitudeInput(String(geo.position.longitude));
    setCoordError(null);
    toast.success('Votre position a été reprise dans les coordonnées.');
  };

  const savePosition = async () => {
    if (!target || selectedId === MANUAL_OPTION || !user) return;
    setSaving(true);
    try {
      await updateListing(selectedId, { latitude: target.lat, longitude: target.lng });
      setVehicles((current) =>
        current.map((vehicle) =>
          vehicle.id === selectedId ? { ...vehicle, latitude: target.lat, longitude: target.lng } : vehicle,
        ),
      );
      storePosition(user.id, selectedId, { latitude: target.lat, longitude: target.lng, updatedAt: Date.now() });
      toast.success('Position enregistrée sur ce véhicule.');
    } catch (err) {
      toast.error(`Enregistrement impossible : ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  if (profile?.account_type !== 'car_rental') {
    return (
      <div className="space-y-5">
        <EmptyState
          title="Réservé aux agences de location de voitures"
          description="Le traçage de véhicule est disponible uniquement pour les comptes « Location de voitures »."
          icon={Radar}
          action={
            <Button asChild variant="outline">
              <Link to="/pro">Retour au tableau de bord</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-xl font-bold text-balance md:text-2xl">
          <Radar className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
          Tracer le véhicule
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-pretty text-muted-foreground">
          Choisissez un véhicule de votre flotte ou saisissez directement ses coordonnées pour retrouver sa position
          sur la carte. Vous pouvez enregistrer la position sur le véhicule pour la retrouver ici à votre prochain
          retour.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4">
          <p className="text-sm font-semibold text-balance">Chargement de la flotte impossible</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">{error}</p>
          <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Position du véhicule</CardTitle>
            <CardDescription className="text-pretty">
              Coordonnées GPS relevées sur le véhicule (boîtier de suivi, téléphone laissé à bord, application de
              géolocalisation…).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="space-y-3" aria-busy="true">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="tracking-vehicle">Véhicule à tracer</Label>
                  <Select value={selectedId} onValueChange={selectVehicle}>
                    <SelectTrigger id="tracking-vehicle">
                      <SelectValue placeholder="Choisir un véhicule" />
                    </SelectTrigger>
                    <SelectContent>
                      {vehicles.map((vehicle) => (
                        <SelectItem key={vehicle.id} value={vehicle.id}>
                          {vehicleTitle(vehicle)}
                          {vehicle.city ? ` — ${vehicle.city}` : ''}
                        </SelectItem>
                      ))}
                      <SelectItem value={MANUAL_OPTION}>Saisie manuelle des coordonnées</SelectItem>
                    </SelectContent>
                  </Select>
                  {vehicles.length === 0 && (
                    <p className="text-[11px] text-pretty text-muted-foreground">
                      Aucun véhicule dans votre flotte pour le moment : utilisez la saisie manuelle, ou{' '}
                      <Link to="/pro/listings/new" className="font-medium text-primary underline underline-offset-2">
                        ajoutez un véhicule
                      </Link>
                      .
                    </p>
                  )}
                </div>

                {selectedVehicle && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-3">
                    <Car className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{vehicleTitle(selectedVehicle)}</span>
                    <AvailabilityBadge availability={selectedVehicle.rental_availability} />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="tracking-latitude">Latitude *</Label>
                    <Input
                      id="tracking-latitude"
                      inputMode="decimal"
                      value={latitudeInput}
                      onChange={(event) => setLatitudeInput(event.target.value)}
                      placeholder="Ex. -4.2634"
                      aria-invalid={Boolean(coordError)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tracking-longitude">Longitude *</Label>
                    <Input
                      id="tracking-longitude"
                      inputMode="decimal"
                      value={longitudeInput}
                      onChange={(event) => setLongitudeInput(event.target.value)}
                      placeholder="Ex. 15.2429"
                      aria-invalid={Boolean(coordError)}
                    />
                  </div>
                </div>
                {coordError && <p className="text-xs text-destructive">{coordError}</p>}
                <p className="text-[11px] text-pretty text-muted-foreground">
                  La virgule est acceptée (ex. -4,2634). Vous trouverez ces coordonnées dans votre application de
                  suivi GPS ou en touchant un point sur Google Maps.
                </p>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button type="button" onClick={locate} className="flex-1">
                    <Crosshair className="mr-2 h-4 w-4" />
                    Trouver le véhicule
                  </Button>
                  <Button type="button" variant="outline" onClick={useMyPosition} disabled={geo.status === 'locating'}>
                    {geo.status === 'locating' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Navigation className="mr-2 h-4 w-4" />}
                    Utiliser ma position
                  </Button>
                </div>

                {selectedId !== MANUAL_OPTION && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    onClick={() => void savePosition()}
                    disabled={!target || saving}
                  >
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Enregistrer cette position sur le véhicule
                  </Button>
                )}
                {!target && selectedId !== MANUAL_OPTION && (
                  <p className="text-[11px] text-pretty text-muted-foreground">
                    Astuce : cliquez d’abord sur « Trouver le véhicule » pour valider les coordonnées, puis
                    enregistrez-les.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Carte de localisation</CardTitle>
            <CardDescription className="text-pretty">
              {target
                ? `${target.label} — ${target.lat}, ${target.lng}`
                : 'La carte affichera la position dès que vous aurez validé des coordonnées.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {target ? (
              <>
                <div className="overflow-hidden rounded-lg border border-border">
                  <iframe
                    key={`${target.lat},${target.lng}`}
                    title={`Position de ${target.label}`}
                    src={mapsEmbedUrl(target.lat, target.lng, target.label)}
                    className="h-[320px] w-full sm:h-[380px]"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button asChild variant="outline" className="flex-1">
                    <a
                      href={directionsUrl({ lat: target.lat, lng: target.lng, query: target.label })}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="mr-2 h-4 w-4" />
                      Ouvrir dans Google Maps
                    </a>
                  </Button>
                  <Button asChild variant="ghost" className="flex-1">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${target.lat},${target.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MapPin className="mr-2 h-4 w-4" />
                      Voir l’adresse exacte
                    </a>
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex h-[320px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 p-6 text-center sm:h-[380px]">
                <MapPin className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="max-w-sm text-sm text-pretty text-muted-foreground">
                  Aucune position affichée pour le moment. Choisissez un véhicule ou saisissez ses coordonnées,
                  puis cliquez sur « Trouver le véhicule ».
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
