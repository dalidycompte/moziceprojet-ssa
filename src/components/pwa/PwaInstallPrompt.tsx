import { Capacitor } from '@capacitor/core';
import { Download, MoreVertical, Plus, Share, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Invitation à installer Mozice sur l'écran d'accueil (PWA).
 *
 * - Android / Chrome : bouton « Installer l'application » qui déclenche la
 *   fenêtre native du navigateur (beforeinstallprompt).
 * - iOS Safari / navigateurs sans installation automatique : guide manuel
 *   en deux étapes (Partager → « Sur l'écran d'accueil »).
 * - Le refus est mémorisé 30 jours ; l'invitation ne réapparaît jamais
 *   après une installation (appinstalled / mode standalone).
 * - Jamais affiché dans l'APK Capacitor (l'application est déjà installée)
 *   ni sur desktop.
 */

const DISMISS_KEY = 'mozice-pwa-dismissed-at';
const DISMISS_DELAY_MS = 30 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 3500;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    /** Événement d'installation capturé dès le chargement de la page (voir index.html). */
    __moziceInstallPrompt?: BeforeInstallPromptEvent;
  }
}

type Platform = 'android' | 'ios' | 'other';

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  // iPad récents se déclarent « Macintosh » avec écran tactile.
  const isIosDevice = /iPhone|iPad|iPod/i.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in window);
  return isIosDevice ? 'ios' : 'other';
}

function isStandalone(): boolean {
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

function wasDismissedRecently(): boolean {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_DELAY_MS;
  } catch {
    return false;
  }
}

export function PwaInstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [platform, setPlatform] = useState<Platform>('other');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const dismiss = useCallback(() => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* stockage indisponible : l'invitation pourra réapparaître plus tard */
    }
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    if (isStandalone() || wasDismissedRecently()) return;

    const detected = detectPlatform();
    setPlatform(detected);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onEarlyInstallPrompt = () => {
      if (window.__moziceInstallPrompt) setDeferredPrompt(window.__moziceInstallPrompt);
    };
    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
      try {
        window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
    };

    // L'événement a pu être capturé avant le démarrage de React (index.html).
    onEarlyInstallPrompt();
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('mozice:install-prompt-ready', onEarlyInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    const timer = window.setTimeout(() => {
      if (!isStandalone() && !wasDismissedRecently()) setVisible(true);
    }, SHOW_DELAY_MS);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('mozice:install-prompt-ready', onEarlyInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  const handleInstall = useCallback(async () => {
    // Installation directe : on privilégie l'événement capturé tôt, puis
    // celui reçu par le composant. Le clic lance alors immédiatement la
    // fenêtre native d'installation du navigateur (Android / Chrome).
    const installPrompt = deferredPrompt ?? window.__moziceInstallPrompt ?? null;
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setVisible(false);
        } else {
          dismiss();
        }
      } catch {
        // Événement déjà consommé ou navigateur capricieux : guide manuel.
        setShowGuide(true);
      } finally {
        setDeferredPrompt(null);
        window.__moziceInstallPrompt = undefined;
      }
      return;
    }
    // Navigateur sans installation directe (iOS Safari, Firefox…) : guide manuel.
    setShowGuide(true);
  }, [deferredPrompt, dismiss]);

  if (!visible) return null;

  const isIos = platform === 'ios';

  return (
    <div
      role="dialog"
      aria-label="Installer Mozice sur votre téléphone"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto w-auto max-w-md animate-in slide-in-from-bottom-4 fade-in duration-300 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96"
    >
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="h-1 bg-primary" aria-hidden="true" />
        <button
          type="button"
          onClick={dismiss}
          aria-label="Ne plus afficher cette invitation"
          className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-4 pr-10">
          <div className="flex items-start gap-3">
            <img
              src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
              alt=""
              aria-hidden="true"
              className="h-12 w-12 shrink-0 rounded-xl border border-border object-cover"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">Installez Mozice</p>
              <p className="mt-0.5 text-xs leading-relaxed text-pretty text-muted-foreground">
                Ajoutez Mozice à votre écran d'accueil pour retrouver vos hôtels, appartements, restaurants et
                voitures en un seul toucher — comme une application, sans passer par le Play Store.
              </p>
            </div>
          </div>

          {showGuide && (
            <ol className="mt-3 space-y-2 rounded-xl bg-muted/60 p-3 text-xs leading-relaxed text-foreground">
              {isIos ? (
                <>
                  <li className="flex items-start gap-2">
                    <Share className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      Touchez le bouton <strong>Partager</strong> en bas de Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Plus className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      Choisissez <strong>« Sur l'écran d'accueil »</strong>, puis <strong>Ajouter</strong>.
                    </span>
                  </li>
                </>
              ) : (
                <>
                  <li className="flex items-start gap-2">
                    <MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      Touchez le menu <strong>⋮</strong> en haut à droite du navigateur.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Download className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      Choisissez <strong>« Installer l'application »</strong> : Mozice s'ajoute directement à
                      votre écran d'accueil.
                    </span>
                  </li>
                </>
              )}
            </ol>
          )}

          <div className="mt-3 flex items-center gap-2">
            <Button type="button" onClick={handleInstall} className="min-h-11 flex-1 gap-2 sm:min-h-10">
              <Download className="h-4 w-4" aria-hidden="true" />
              Installer l'application
            </Button>
            <Button type="button" variant="ghost" onClick={dismiss} className="min-h-11 shrink-0 sm:min-h-10">
              Plus tard
            </Button>
          </div>
          <p className={cn('mt-2 text-center text-[11px] text-muted-foreground')}>
            Gratuit · Aucun téléchargement depuis le Play Store · Se désinstalle comme n'importe quelle application
          </p>
        </div>
      </div>
    </div>
  );
}
