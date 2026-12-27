import { useEffect, useState } from 'react';

/**
 * Horloge réactive : renvoie l'horodatage courant et le rafraîchit
 * périodiquement, afin que les compteurs et dates d'expiration affichés
 * restent exacts sans rechargement de page.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return now;
}
