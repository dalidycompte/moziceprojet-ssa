import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { PushNotifications } from '@capacitor/push-notifications';

/** Demande les accès nécessaires aux fonctionnalités natives de Mozice. */
export function NativePermissions() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let active = true;
    const requestPermissions = async () => {
      try {
        await Camera.requestPermissions({ permissions: ['camera', 'photos'] });
      } catch (error) {
        console.warn('Camera/gallery permission request failed', error);
      }
      try {
        await Geolocation.requestPermissions();
      } catch (error) {
        console.warn('Location permission request failed', error);
      }
      try {
        const notification = await PushNotifications.requestPermissions();
        if (active && notification.receive === 'granted') {
          // L’enregistrement auprès d’un fournisseur push sera ajouté lorsque
          // le serveur de notifications sera configuré.
        }
      } catch (error) {
        console.warn('Notification permission request failed', error);
      }
    };

    void requestPermissions();
    return () => {
      active = false;
    };
  }, []);

  return null;
}
