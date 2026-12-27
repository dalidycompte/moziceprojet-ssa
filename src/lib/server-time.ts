import { supabase } from '@/db/supabase';

/**
 * Référence temporelle centralisée et fiable.
 *
 * L'application ne fait jamais confiance à l'horloge réglée sur l'appareil
 * de l'utilisateur : elle interroge l'heure du serveur PostgreSQL (fonction
 * `server_now()`, horodatage UTC) et calcule le décalage entre cette heure
 * et l'horloge locale. L'heure affichée vaut alors
 * `Date.now() + décalage`, ce qui reste exact même si l'appareil est mal
 * réglé, et se recale automatiquement toutes les 5 minutes et à chaque
 * retour au premier plan.
 *
 * Toutes les dates sont stockées en UTC dans la base (`timestamptz`) et
 * converties dans le fuseau du pays de l'utilisateur uniquement pour
 * l'affichage (cf. getCountryTimeZone / formatSubscriptionEnd).
 */

let offsetMs = 0;
let synchronized = false;
let lastSyncAt = 0;
let syncPromise: Promise<void> | null = null;

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

/** Décalage (en ms) à ajouter à l'horloge de l'appareil pour obtenir l'heure serveur. */
export function getServerTimeOffset(): number {
  return offsetMs;
}

/** `true` dès qu'au moins une synchronisation avec le serveur a réussi. */
export function isServerTimeSynchronized(): boolean {
  return synchronized;
}

/** Heure courante selon le serveur (UTC), indépendante du réglage de l'appareil. */
export function getServerNow(): number {
  return Date.now() + offsetMs;
}

export function subscribeServerTime(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Interroge le serveur et recalcule le décalage. En cas d'échec réseau,
 * on conserve le dernier décalage connu (ou 0) plutôt que de bloquer l'UI.
 */
export async function syncServerTime(): Promise<void> {
  if (syncPromise) return syncPromise;
  syncPromise = (async () => {
    try {
      const before = Date.now();
      const { data, error } = await supabase.rpc('server_now' as never);
      const after = Date.now();
      if (error) throw error;
      const serverMs = new Date(data as unknown as string).getTime();
      if (!Number.isNaN(serverMs)) {
        // Milieu de l'aller-retour réseau : meilleure estimation de l'instant
        // local correspondant à l'heure renvoyée par le serveur.
        const localMid = before + (after - before) / 2;
        offsetMs = Math.round(serverMs - localMid);
        synchronized = true;
        lastSyncAt = Date.now();
        notify();
      }
    } catch {
      // Hors ligne ou serveur injoignable : on garde le décalage précédent.
    } finally {
      syncPromise = null;
    }
  })();
  return syncPromise;
}

/** Resynchronise si la dernière synchronisation date de plus de `maxAgeMs`. */
export function syncServerTimeIfStale(maxAgeMs = 5 * 60_000): void {
  if (Date.now() - lastSyncAt > maxAgeMs) void syncServerTime();
}
