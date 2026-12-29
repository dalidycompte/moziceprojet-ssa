import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

/** Autorisation de localisation requise par les parcours géolocalisés du WebView. */
export function NativePermissions() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void Geolocation.requestPermissions().catch((error) => {
      console.warn('Location permission request failed', error);
    });
  }, []);

  return null;
}
