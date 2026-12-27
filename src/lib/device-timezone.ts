import { getCountry, getCountryTimeZone } from '@/lib/countries';

/**
 * Fuseau horaire de l'appareil (téléphone, tablette ou ordinateur) de
 * l'utilisateur, tel que rapporté par le système : c'est lui qui détermine
 * l'heure locale affichée dans l'application.
 *
 * Priorité d'affichage retenue pour toutes les dates et heures :
 *  1. le fuseau de l'appareil (réglage du téléphone / navigateur) ;
 *  2. à défaut, le fuseau du pays de l'utilisateur (profil ou pays détecté) ;
 *  3. en dernier recours, UTC.
 *
 * L'instant affiché reste toujours celui du serveur (cf. server-time) :
 * seul le fuseau de conversion change, jamais la référence temporelle.
 */
export function getDeviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Fuseau à utiliser pour l'affichage local : appareil d'abord, pays ensuite, UTC en dernier. */
export function getDisplayTimeZone(countryCode?: string | null): string {
  return getDeviceTimeZone() ?? getCountryTimeZone(countryCode) ?? 'UTC';
}

/**
 * Libellé lisible du fuseau d'affichage, précisant toujours la source :
 * « heure de votre appareil (Europe/Paris) » ou, si le fuseau de l'appareil
 * est indisponible, « heure de <Pays> (<fuseau du pays>) ».
 */
export function getDisplayTimeZoneLabel(countryCode?: string | null): string {
  const deviceTimeZone = getDeviceTimeZone();
  if (deviceTimeZone) return `heure de votre appareil (${deviceTimeZone.replace(/_/g, ' ')})`;
  const countryTimeZone = getCountryTimeZone(countryCode);
  if (countryTimeZone) return `heure de ${getCountry(countryCode).name} (${countryTimeZone.replace(/_/g, ' ')})`;
  return 'heure locale (UTC)';
}
