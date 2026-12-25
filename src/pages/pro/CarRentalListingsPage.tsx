import { Car, Eye, ImageOff, Loader2, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { AvailabilityBadge, RentalPriceLine, VehicleSpecs, vehicleTitle } from '@/components/pro/CarRentalSummary';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { LISTING_STATUS_CLASS, LISTING_STATUS_LABEL, RENTAL_AVAILABILITY_LABEL } from '@/lib/constants';
import { deleteListingCascade, fetchMyImages, fetchMyListings, updateListing } from '@/services/api';
import type { Listing, ListingStatus } from '@/types/types';

type StatusFilter = 'all' | ListingStatus;
type AvailabilityFilter = 'all' | 'available' | 'rented' | 'maintenance' | 'on_request';

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'published', label: 'Publiés' },
  { value: 'pending', label: 'En attente' },
  { value: 'draft', label: 'Brouillons' },
  { value: 'rejected', label: 'Rejetés' },
  { value: 'suspended', label: 'Suspendus' },
];

const AVAILABILITY_OPTIONS = Object.entries(RENTAL_AVAILABILITY_LABEL);

export default function CarRentalListingsPage() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Listing[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Listing | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [listingRows, imageRows] = await Promise.all([fetchMyListings(user.id), fetchMyImages(user.id)]);
      setVehicles(Array.isArray(listingRows) ? listingRows : []);
      const map: Record<string, string> = {};
      [...(Array.isArray(imageRows) ? imageRows : [])]
        .sort((a, b) => a.sort_order - b.sort_order)
        .forEach((image) => {
          if (!map[image.listing_id]) map[image.listing_id] = image.url;
        });
      setCovers(map);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return vehicles.filter((vehicle) => {
      if (status !== 'all' && vehicle.status !== status) return false;
      if (availability !== 'all' && (vehicle.rental_availability ?? 'available') !== availability) return false;
      if (!term) return true;
      const haystack = [
        vehicle.title,
        vehicle.vehicle_brand ?? '',
        vehicle.vehicle_model ?? '',
        vehicle.vehicle_body_type ?? '',
        vehicle.city ?? '',
        vehicle.district ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [vehicles, status, availability, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: vehicles.length };
    vehicles.forEach((vehicle) => {
      map[vehicle.status] = (map[vehicle.status] ?? 0) + 1;
    });
    return map;
  }, [vehicles]);

  const availabilityCounts = useMemo(() => {
    const map: Record<string, number> = { all: vehicles.length };
    vehicles.forEach((vehicle) => {
      const key = vehicle.rental_availability ?? 'available';
      map[key] = (map[key] ?? 0) + 1;
    });
    return map;
  }, [vehicles]);

  const changeAvailability = async (vehicle: Listing, next: string) => {
    if (next === (vehicle.rental_availability ?? 'available')) return;
    setBusyId(vehicle.id);
    try {
      await updateListing(vehicle.id, { rental_availability: next });
      setVehicles((current) =>
        current.map((item) => (item.id === vehicle.id ? { ...item, rental_availability: next } : item)),
      );
      toast.success(`${vehicleTitle(vehicle)} : ${RENTAL_AVAILABILITY_LABEL[next] ?? next}.`);
    } catch (err) {
      toast.error(`Mise à jour impossible : ${(err as Error).message}`);
    } finally {
      setBusyId(null);
    }
  };

  const toggleVisibility = async (vehicle: Listing) => {
    const isVisible = vehicle.status === 'published';
    setBusyId(vehicle.id);
    try {
      if (isVisible) {
        await updateListing(vehicle.id, { status: 'draft' });
        toast.success('Véhicule désactivé : il n’est plus visible publiquement.');
      } else {
        await updateListing(vehicle.id, { status: 'pending' });
        toast.success('Véhicule soumis à validation.');
      }
      await load();
    } catch (err) {
      toast.error(`Action impossible : ${(err as Error).message}`);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteListingCascade(deleteTarget.id);
      toast.success('Véhicule supprimé définitivement.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(`Suppression impossible : ${(err as Error).message}`);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-full" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-64 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-balance md:text-2xl">Ma flotte de véhicules</h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            Gérez vos voitures, leurs tarifs de location et leur disponibilité en temps réel.
          </p>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/pro/listings/new">
            <Plus className="mr-2 h-4 w-4" />
            Ajouter un véhicule
          </Link>
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-sm font-medium text-destructive">Impossible de charger votre flotte.</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Tabs value={status} onValueChange={(value) => setStatus(value as StatusFilter)} className="min-w-0">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 xl:w-auto">
            {FILTERS.map((filter) => (
              <TabsTrigger key={filter.value} value={filter.value} className="text-xs">
                {filter.label}
                <span className="ml-1.5 text-[10px] text-muted-foreground">{counts[filter.value] ?? 0}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={availability} onValueChange={(value) => setAvailability(value as AvailabilityFilter)}>
            <SelectTrigger className="w-full sm:w-[190px]" aria-label="Filtrer par disponibilité">
              <SelectValue placeholder="Disponibilité" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes disponibilités ({availabilityCounts.all})</SelectItem>
              {AVAILABILITY_OPTIONS.map(([optionValue, label]) => (
                <SelectItem key={optionValue} value={optionValue}>
                  {label} ({availabilityCounts[optionValue] ?? 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Marque, modèle, ville…"
              className="pl-9"
              aria-label="Rechercher un véhicule"
            />
          </div>
        </div>
      </div>

      {vehicles.length === 0 ? (
        <EmptyState
          title="Aucun véhicule dans la flotte"
          description="Ajoutez votre première voiture pour être visible auprès des clients qui louent sur Mozice."
          icon={Car}
          action={
            <Button asChild>
              <Link to="/pro/listings/new">
                <Plus className="mr-2 h-4 w-4" />
                Ajouter un véhicule
              </Link>
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Aucun résultat"
          description="Aucun véhicule ne correspond à ces filtres ou à cette recherche."
          icon={Search}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setStatus('all');
                setAvailability('all');
                setSearch('');
              }}
            >
              Réinitialiser les filtres
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((vehicle) => {
              const cover = covers[vehicle.id];
              return (
                <Card key={vehicle.id} className="min-w-0 overflow-hidden border-border shadow-card">
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted">
                    {cover ? (
                      <img src={cover} alt={vehicleTitle(vehicle)} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                        Photo à venir
                      </div>
                    )}
                    <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                      <AvailabilityBadge availability={vehicle.rental_availability} className="shadow-sm" />
                      <Badge className={`${LISTING_STATUS_CLASS[vehicle.status]} shadow-sm`}>
                        {LISTING_STATUS_LABEL[vehicle.status]}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="space-y-3 p-4">
                    <div className="min-w-0">
                      <Link
                        to={`/pro/listings/${vehicle.id}/edit`}
                        className="block truncate text-sm font-semibold hover:text-primary"
                      >
                        {vehicleTitle(vehicle)}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {[vehicle.district, vehicle.city].filter(Boolean).join(', ') || 'Localisation à confirmer'}
                      </p>
                      {vehicle.rejection_reason && (
                        <p className="mt-1 truncate text-[11px] text-destructive">{vehicle.rejection_reason}</p>
                      )}
                    </div>

                    <VehicleSpecs listing={vehicle} />

                    <div className="rounded-md border border-border bg-muted/40 p-2.5 text-xs">
                      <RentalPriceLine listing={vehicle} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" />
                        {vehicle.views_count} vues
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicle.amenities?.length ?? 0} équipement(s)</span>
                    </div>

                    <div className="space-y-2 border-t border-border pt-3">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`avail-${vehicle.id}`} className="shrink-0 text-xs font-medium">
                          Disponibilité
                        </label>
                        <Select
                          value={vehicle.rental_availability ?? 'available'}
                          onValueChange={(next) => void changeAvailability(vehicle, next)}
                          disabled={busyId === vehicle.id}
                        >
                          <SelectTrigger id={`avail-${vehicle.id}`} className="h-8 flex-1 text-xs">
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
                      <div className="flex flex-wrap items-center gap-1">
                        <Button asChild variant="ghost" size="sm">
                          <Link to={`/pro/listings/${vehicle.id}/edit`}>
                            <Pencil className="mr-1 h-3.5 w-3.5" />
                            Modifier
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === vehicle.id}
                          onClick={() => void toggleVisibility(vehicle)}
                        >
                          {busyId === vehicle.id ? (
                            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Power className="mr-1 h-3.5 w-3.5" />
                          )}
                          {vehicle.status === 'published' ? 'Désactiver' : 'Activer'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(vehicle)}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          Supprimer
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <p className="text-[11px] text-pretty text-muted-foreground">
            « Activer » soumet le véhicule à la validation de l'équipe Mozice ; « Désactiver » le repasse en brouillon
            et le masque immédiatement du public. La disponibilité se change à tout moment, sans republier.
          </p>
        </>
      )}

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => (!open ? setDeleteTarget(null) : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce véhicule ?</AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">
              « {deleteTarget ? vehicleTitle(deleteTarget) : ''} » sera supprimé définitivement de votre flotte, avec
              ses photos. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Suppression…' : 'Supprimer définitivement'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
