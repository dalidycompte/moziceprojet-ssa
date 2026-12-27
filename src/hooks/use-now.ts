import { useEffect, useState } from 'react';
import { getServerNow, isServerTimeSynchronized, subscribeServerTime, syncServerTime } from '@/lib/server-time';

/**
 * Horloge réactive basée sur l'heure du serveur (et non sur l'horloge
 * réglée sur l'appareil) : renvoie l'horodatage courant et le rafraîchit
 * périodiquement, afin que les compteurs, dates d'expiration et l'horloge
 * affichée restent exacts sans rechargement de page.
 *
 * La synchronisation avec le serveur est relancée toutes les 5 minutes,
 * au retour au premier plan et à la reconnexion réseau.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => getServerNow());

  useEffect(() => {
    let cancelled = false;

    const tick = () => {
      if (!cancelled) setNow(getServerNow());
    };

    // Première synchronisation (ou nouvelle si jamais réussie).
    if (!isServerTimeSynchronized()) void syncServerTime().then(tick);
    else tick();

    const unsubscribe = subscribeServerTime(tick);
    const id = window.setInterval(tick, intervalMs);
    const resyncId = window.setInterval(() => void syncServerTime(), 5 * 60_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncServerTime().then(tick);
      }
    };
    const onOnline = () => void syncServerTime().then(tick);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      unsubscribe();
      window.clearInterval(id);
      window.clearInterval(resyncId);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [intervalMs]);

  return now;
}
