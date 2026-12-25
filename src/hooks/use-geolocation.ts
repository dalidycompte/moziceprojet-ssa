import { useCallback, useRef, useState } from 'react';

export interface GeoPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export type GeoStatus = 'idle' | 'locating' | 'success' | 'error';

function geoErrorMessage(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "L'accès à votre position a été refusé. Autorisez la géolocalisation dans les réglages de votre navigateur ou de votre téléphone, puis réessayez.";
    case error.POSITION_UNAVAILABLE:
      return "Position indisponible. Vérifiez que le service de localisation de votre appareil est activé, puis réessayez.";
    case error.TIMEOUT:
      return "La localisation a pris trop de temps. Rapprochez-vous d'une fenêtre ou d'un endroit dégagé, puis réessayez.";
    default:
      return 'Impossible de récupérer votre position. Réessayez dans un instant.';
  }
}

/**
 * Capture la position physique de l'appareil via l'API Geolocation du navigateur.
 * Aucune saisie manuelle de coordonnées n'est possible : la position vient du capteur.
 */
export function useGeolocation() {
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const pending = useRef(false);

  const request = useCallback(() => {
    if (pending.current) return;

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('error');
      setMessage(
        "La géolocalisation n'est pas disponible sur cet appareil. Utilisez un téléphone ou un navigateur récent pour capturer la position de votre établissement.",
      );
      return;
    }

    pending.current = true;
    setStatus('locating');
    setMessage(null);

    navigator.geolocation.getCurrentPosition(
      (result) => {
        pending.current = false;
        setPosition({
          latitude: Number(result.coords.latitude.toFixed(6)),
          longitude: Number(result.coords.longitude.toFixed(6)),
          accuracy: Math.round(result.coords.accuracy),
        });
        setStatus('success');
        setMessage(null);
      },
      (error) => {
        pending.current = false;
        setStatus('error');
        setMessage(geoErrorMessage(error));
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setPosition(null);
    setMessage(null);
  }, []);

  return { status, position, message, request, reset };
}
