import { useCallback, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

/**
 * Favoris enregistrés sur l'appareil du visiteur.
 * Aucun compte n'est requis : les identifiants d'annonces sont conservés
 * dans le stockage local du navigateur et synchronisés entre les onglets.
 */

const STORAGE_KEY = 'mozice:favorites:v1';
const CHANGE_EVENT = 'mozice:favorites-changed';
const EMPTY: string[] = [];

let cache: string[] | null = null;

function sanitize(value: unknown): string[] {
  if (!Array.isArray(value)) return EMPTY;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

function read(): string[] {
  if (cache) return cache;
  if (typeof window === 'undefined') return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    cache = raw ? sanitize(JSON.parse(raw)) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function persist(ids: string[]): void {
  cache = ids;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Stockage indisponible (navigation privée, quota) : l'état reste en mémoire.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cache = null;
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', handleStorage);
  };
}

export function getFavoriteIds(): string[] {
  return read();
}

export function isFavoriteListing(id: string): boolean {
  return read().includes(id);
}

/** Ajoute ou retire une annonce des favoris. Renvoie le nouvel état. */
export function toggleFavoriteListing(id: string): boolean {
  const current = read();
  const exists = current.includes(id);
  persist(exists ? current.filter((item) => item !== id) : [id, ...current]);
  return !exists;
}

export function removeFavoriteListing(id: string): void {
  const current = read();
  if (!current.includes(id)) return;
  persist(current.filter((item) => item !== id));
}

export function clearFavoriteListings(): void {
  persist(EMPTY);
}

export function useFavorites() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  const isFavorite = useCallback((id: string) => ids.includes(id), [ids]);
  return {
    ids,
    count: ids.length,
    isFavorite,
    toggle: toggleFavoriteListing,
    remove: removeFavoriteListing,
    clear: clearFavoriteListings,
  };
}

/** Bascule un favori et affiche une confirmation discrète. */
export function useFavoriteToggle() {
  const { isFavorite, toggle } = useFavorites();
  const toggleFavorite = useCallback(
    (id: string) => {
      const added = toggle(id);
      toast.success(added ? 'Annonce ajoutée à vos favoris.' : 'Annonce retirée de vos favoris.');
      return added;
    },
    [toggle],
  );
  return { isFavorite, toggleFavorite };
}
