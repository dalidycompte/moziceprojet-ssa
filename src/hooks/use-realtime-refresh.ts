import { useEffect, useRef } from 'react';
import { supabase } from '@/db/supabase';

/**
 * Rafraîchissement automatique des tableaux de bord dès qu'une ligne
 * concernée change dans Supabase (publication, abonnement, paiement,
 * suspension, message, avis…), sans rechargement manuel de la page.
 *
 * - Les événements sont filtrés côté serveur par Supabase Realtime et
 *   soumis aux politiques RLS : un professionnel ne reçoit que les
 *   changements de ses propres lignes, un administrateur reçoit tout.
 * - Les rafales d'événements sont débouncées (300 ms) pour éviter les
 *   rechargements en boucle.
 * - En secours, si le canal temps réel est coupé, un rechargement doux
 *   toutes les 60 s garantit que l'écran ne reste jamais figé.
 */

export interface RealtimeSubscriptionSpec {
  table: string;
  /** Filtre Realtime optionnel, ex. `owner_id=eq.<uuid>` ou `business_id=eq.<uuid>`. */
  filter?: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
}

interface UseRealtimeRefreshOptions {
  /** Nom unique du canal (suffixé par l'utilisateur pour éviter les collisions). */
  channelName: string;
  /** Identifiant d'activation : l'abonnement ne démarre que s'il est défini. */
  enabledFor: string | null | undefined;
  specs: RealtimeSubscriptionSpec[];
  onRefresh: () => void | Promise<void>;
  /** Délai de regroupement des événements (ms). */
  debounceMs?: number;
  /** Rechargement de secours périodique (ms), 0 pour désactiver. */
  fallbackMs?: number;
}

export function useRealtimeRefresh({
  channelName,
  enabledFor,
  specs,
  onRefresh,
  debounceMs = 300,
  fallbackMs = 60_000,
}: UseRealtimeRefreshOptions) {
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const specsKey = specs.map((spec) => `${spec.event ?? '*'}:${spec.table}:${spec.filter ?? ''}`).join('|');

  useEffect(() => {
    if (!enabledFor) return;

    let timer: number | undefined;
    let disposed = false;

    const schedule = () => {
      if (disposed) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!disposed) void refreshRef.current();
      }, debounceMs);
    };

    const channel = supabase.channel(channelName);
    specs.forEach((spec) => {
      channel.on(
        'postgres_changes',
        {
          event: spec.event ?? '*',
          schema: 'public',
          table: spec.table,
          ...(spec.filter ? { filter: spec.filter } : {}),
        },
        schedule,
      );
    });
    channel.subscribe();

    const fallbackId =
      fallbackMs > 0
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') void refreshRef.current();
          }, fallbackMs)
        : undefined;

    const onVisible = () => {
      if (document.visibilityState === 'visible') schedule();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      if (fallbackId) window.clearInterval(fallbackId);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
    // specsKey fige la liste des tables/filtres tant que l'utilisateur ne change pas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, enabledFor, specsKey, debounceMs, fallbackMs]);
}
