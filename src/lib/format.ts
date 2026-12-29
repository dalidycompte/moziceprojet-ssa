import { getDisplayTimeZone, getDisplayTimeZoneLabel } from '@/lib/device-timezone';
import { getServerNow } from '@/lib/server-time';

export function formatCurrency(amount: number | null | undefined, currency = 'XAF'): string {
  if (amount === null || amount === undefined) return '—';
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount);
  return `${formatted} ${currency}`;
}

export function formatCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '0';
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(amount);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(
    new Date(value),
  );
}

export function formatPublicationDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

/**
 * Date ET heure exactes de fin d'abonnement, converties dans le fuseau
 * horaire de l'appareil de l'utilisateur (téléphone, tablette ou
 * ordinateur ; ex. « 3 janv. 2027 à 14:30 (heure de votre appareil,
 * Africa/Brazzaville) »). Si le fuseau de l'appareil est indisponible,
 * on retombe sur celui du pays de l'utilisateur, puis sur UTC. Le libellé
 * précise toujours la source du fuseau pour éviter toute ambiguïté.
 */
export function formatSubscriptionEnd(
  value: string | null | undefined,
  countryCode?: string | null,
  _countryName?: string | null,
): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const timeZone = getDisplayTimeZone(countryCode);
  let formatted: string;
  try {
    formatted = new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(date);
  } catch {
    formatted = new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
    return formatted;
  }
  const zoneLabel = getDisplayTimeZoneLabel(countryCode);
  return `${formatted} (${zoneLabel})`;
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return '—';
  const diff = getServerNow() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  return formatDate(value);
}

export function daysLeft(value: string | null | undefined): number {
  if (!value) return 0;
  return Math.max(0, Math.ceil((new Date(value).getTime() - getServerNow()) / 86400000));
}

export function initials(first?: string | null, last?: string | null): string {
  return `${(first ?? '').charAt(0)}${(last ?? '').charAt(0)}`.toUpperCase() || 'MZ';
}

export function whatsappLink(phone: string | null | undefined, message?: string): string {
  const digits = (phone ?? '').replace(/[^\d]/g, '');
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${text}`;
}

/**
 * Clé Google Maps Embed : lue depuis la variable de build publique
 * `VITE_GOOGLE_MAPS_API_KEY` (jamais codée en dur dans le dépôt).
 * L'ancienne clé codée en dur a été exposée dans l'historique Git :
 * elle doit être régénérée et restreinte aux référents HTTP du site
 * dans Google Cloud Console, puis la nouvelle valeur définie comme
 * secret/variable du workflow de déploiement. Sans clé configurée,
 * les cartes intégrées ne s'affichent pas (le reste du site fonctionne).
 */
const MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

export function mapsEmbedUrl(lat: number | null, lng: number | null, query?: string | null): string {
  const key = MAPS_KEY;
  if (!key) return '';
  if (lat !== null && lng !== null) {
    return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${lat},${lng}&language=fr&region=cn&zoom=15`;
  }
  return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${encodeURIComponent(query ?? 'Brazzaville, Congo')}&language=fr&region=cn&zoom=13`;
}

export function primaryPrice(listing: {
  price_night?: number | null;
  price_day?: number | null;
  price_hour?: number | null;
  price_week?: number | null;
  price_month?: number | null;
  price_sejour?: number | null;
}): { amount: number | null; unit: string } {
  if (listing.price_night) return { amount: listing.price_night, unit: '/ nuit' };
  if (listing.price_day) return { amount: listing.price_day, unit: '/ jour' };
  if (listing.price_hour) return { amount: listing.price_hour, unit: '/ heure' };
  if (listing.price_week) return { amount: listing.price_week, unit: '/ semaine' };
  if (listing.price_month) return { amount: listing.price_month, unit: '/ mois' };
  if (listing.price_sejour) return { amount: listing.price_sejour, unit: '/ séjour' };
  return { amount: null, unit: '' };
}

/**
 * Carte intégrée affichant directement l'itinéraire entre le point de départ
 * du visiteur et l'établissement, sans quitter la page.
 */
export function mapsDirectionsEmbedUrl(
  origin: { lat: number; lng: number } | string,
  destination: { lat: number | null; lng: number | null; query: string },
): string {
  if (!MAPS_KEY) return '';
  const originParam = typeof origin === 'string' ? origin : `${origin.lat},${origin.lng}`;
  const destinationParam =
    destination.lat !== null && destination.lng !== null
      ? `${destination.lat},${destination.lng}`
      : destination.query;
  const params = new URLSearchParams({
    key: MAPS_KEY,
    origin: originParam,
    destination: destinationParam,
    mode: 'driving',
    language: 'fr',
    region: 'cn',
  });
  return `https://www.google.com/maps/embed/v1/directions?${params.toString()}`;
}

/**
 * Lien d'itinéraire Google Maps. Sans point de départ, Google Maps laisse le
 * visiteur choisir manuellement son origine (utile si la géolocalisation est refusée).
 */
export function directionsUrl(
  destination: { lat: number | null; lng: number | null; query: string },
  origin?: { lat: number; lng: number } | null,
): string {
  const params = new URLSearchParams({ api: '1', travelmode: 'driving', destination: '' });
  if (destination.lat !== null && destination.lng !== null) {
    params.set('destination', `${destination.lat},${destination.lng}`);
  } else {
    params.set('destination', destination.query);
  }
  if (origin) params.set('origin', `${origin.lat},${origin.lng}`);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * URL du service routier public OSRM (sans clé API), utilisée par la carte
 * de repli OpenStreetMap quand aucune clé Google Maps n'est configurée.
 * Renvoie le tracé routier (GeoJSON) entre le visiteur et l'annonce.
 */
export function osrmRouteUrl(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
): string {
  return `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
}

/**
 * URL du géocodeur public Nominatim (sans clé API), utilisée pour transformer
 * le point de départ saisi manuellement par le visiteur en coordonnées,
 * afin de dessiner l'itinéraire sur la carte OpenStreetMap.
 */
export function nominatimSearchUrl(query: string): string {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '1',
    'accept-language': 'fr',
  });
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`;
}
