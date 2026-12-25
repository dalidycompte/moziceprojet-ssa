import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Sauvegarde automatique des saisies de formulaire dans le stockage local.
 * Les données sont écrites après une courte temporisation, puis immédiatement
 * lorsque la page est masquée ou fermée, afin de ne jamais perdre la saisie.
 */

export type DraftStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface StoredDraft<T> {
  value: T;
  savedAt: number;
}

const PREFIX = 'mozice:draft:';

export function readDraft<T>(key: string): StoredDraft<T> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft<T>;
    if (!parsed || typeof parsed !== 'object' || !('value' in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearDraft(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Stockage indisponible : rien à nettoyer.
  }
}

interface UseFormDraftOptions {
  enabled?: boolean;
  delay?: number;
}

export function useFormDraft<T>(key: string, value: T, options: UseFormDraftOptions = {}) {
  const { enabled = true, delay = 700 } = options;
  const [status, setStatus] = useState<DraftStatus>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const mounted = useRef(false);
  const timer = useRef<number | null>(null);
  const latestRef = useRef(value);
  latestRef.current = value;
  const keyRef = useRef(key);
  keyRef.current = key;

  const write = useCallback(() => {
    try {
      const stamp = Date.now();
      window.localStorage.setItem(PREFIX + keyRef.current, JSON.stringify({ value: latestRef.current, savedAt: stamp }));
      setSavedAt(stamp);
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setStatus('saving');
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(write, delay);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [enabled, delay, write, value]);

  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      try {
        // Toujours la dernière saisie, même si le délai de 700 ms n'est pas écoulé
        // (bascule vers une autre application, verrouillage de l'écran, fermeture…).
        window.localStorage.setItem(
          PREFIX + keyRef.current,
          JSON.stringify({ value: latestRef.current, savedAt: Date.now() }),
        );
      } catch {
        // Ignoré : la saisie reste en mémoire.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('blur', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('blur', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled]);

  const clear = useCallback(() => {
    clearDraft(key);
    setStatus('idle');
    setSavedAt(null);
  }, [key]);

  return { status, savedAt, clear };
}
