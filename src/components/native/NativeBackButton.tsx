import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export function NativeBackButton() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listener = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      // Dans l’application, le bouton Retour doit revenir à l’écran précédent.
      // Sur l’accueil, il quitte Android uniquement lorsqu’il n’y a plus
      // d’historique à parcourir.
      if (canGoBack || location.pathname !== '/') {
        if (window.history.length > 1 && location.pathname !== '/') {
          navigate(-1);
        } else if (location.pathname !== '/') {
          navigate('/');
        } else {
          void CapacitorApp.exitApp();
        }
      } else {
        void CapacitorApp.exitApp();
      }
    });

    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [location.pathname, navigate]);

  return null;
}
