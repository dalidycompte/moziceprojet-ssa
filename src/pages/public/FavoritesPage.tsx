import { Heart, Loader2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { ListingCard } from '@/components/public/ListingCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFavorites } from '@/lib/favorites';
import { fetchListingsByIds } from '@/services/api';
import type { ListingCardData } from '@/types/types';

export default function FavoritesPage() {
  const { ids, count, remove, clear } = useFavorites();
  const [favorites, setFavorites] = useState<ListingCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFavorites = useCallback(async () => {
    if (ids.length === 0) {
      setFavorites([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchListingsByIds(ids);
      setFavorites(data);
    } catch (loadError) {
      setFavorites([]);
      setError((loadError as Error).message || 'Le chargement de vos favoris a échoué.');
    } finally {
      setLoading(false);
    }
  }, [ids]);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites]);

  const handleRemove = (listing: ListingCardData) => {
    remove(listing.id);
    setFavorites((current) => current.filter((item) => item.id !== listing.id));
    toast.success('Annonce retirée de vos favoris.');
  };

  const handleClear = () => {
    clear();
    setFavorites([]);
    toast.success('Tous vos favoris ont été effacés de cet appareil.');
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Mon espace</p>
          <h1 className="text-xl font-bold text-balance md:text-3xl">Mes favoris</h1>
          <p className="text-sm text-pretty text-muted-foreground">
            {loading
              ? 'Chargement de vos annonces enregistrées…'
              : `${count} annonce${count > 1 ? 's' : ''} enregistrée${count > 1 ? 's' : ''} sur cet appareil`}
          </p>
        </div>
        {count > 0 && !loading ? (
          <Button variant="outline" onClick={handleClear} className="shrink-0 gap-2">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Tout effacer
          </Button>
        ) : null}
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-pretty text-muted-foreground">
        <Heart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0">
          Vos favoris sont conservés sur cet appareil, sans compte. Ils restent disponibles à votre prochaine visite.
        </span>
      </p>

      {loading && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2 p-3.5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-pretty">Impossible de charger vos favoris. {error}</p>
          <Button variant="outline" onClick={() => void loadFavorites()} className="shrink-0 gap-2">
            <Loader2 className="h-4 w-4" aria-hidden="true" />
            Réessayer
          </Button>
        </div>
      )}

      {!loading && !error && favorites.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title="Aucun favori pour le moment"
            description="Parcourez les annonces et touchez le cœur pour les enregistrer ici, sans créer de compte."
            icon={Heart}
            action={
              <Button asChild className="gap-2">
                <Link to="/hotels">Découvrir les hôtels</Link>
              </Button>
            }
          />
        </div>
      )}

      {!loading && !error && favorites.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {favorites.map((listing) => (
            <ListingCard key={listing.id} listing={listing} isFavorite onToggleFavorite={handleRemove} />
          ))}
        </div>
      )}
    </div>
  );
}
