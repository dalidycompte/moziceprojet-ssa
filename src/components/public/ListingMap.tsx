import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation } from 'lucide-react';
import { mapsDirectionsEmbedUrl, mapsEmbedUrl, nominatimSearchUrl, osrmRouteUrl } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface MapPoint {
  lat: number;
  lng: number;
}

interface ListingMapProps {
  /** Coordonnées de l'annonce (null si inconnues : on centre sur la requête texte). */
  destination: MapPoint | null;
  destinationLabel: string;
  /** Position du visiteur (GPS) ou point de départ saisi manuellement (texte). */
  origin: MapPoint | string | null;
  originLabel?: string;
  className?: string;
  /** Hauteur de la carte intégrée (défaut : pages d'annonce). */
  heightClassName?: string;
}

/**
 * Carte intégrée d'une annonce.
 *
 * - Si une clé Google Maps est configurée (VITE_GOOGLE_MAPS_API_KEY), on garde
 *   l'intégration Google historique (embed place / directions).
 * - Sinon, repli sur OpenStreetMap + Leaflet (aucune clé requise) : tuiles OSM,
 *   marqueur de l'annonce, marqueur bleu de la position du visiteur et tracé
 *   de l'itinéraire routier calculé par le service public OSRM.
 */

function divIcon(html: string, className: string): L.DivIcon {
  return L.divIcon({
    html,
    className,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

const destinationIcon = divIcon(
  '<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#e11d48;border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45);color:#fff;font-size:15px;line-height:1">📍</div>',
  'mozice-marker-destination',
);

const originIcon = divIcon(
  '<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#2563eb;border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45);color:#fff;font-size:15px;line-height:1">➤</div>',
  'mozice-marker-origin',
);

function isMapPoint(value: MapPoint | string | null): value is MapPoint {
  return value !== null && typeof value === 'object';
}

export function ListingMap({
  destination,
  destinationLabel,
  origin,
  originLabel = 'Votre position',
  className,
  heightClassName = 'h-64 md:h-80',
}: ListingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [routeStatus, setRouteStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number } | null>(null);
  const [geocodedOrigin, setGeocodedOrigin] = useState<MapPoint | null>(null);
  const [originGeocodeFailed, setOriginGeocodeFailed] = useState(false);

  const googlePlaceUrl = useMemo(
    () => mapsEmbedUrl(destination?.lat ?? null, destination?.lng ?? null, destinationLabel),
    [destination, destinationLabel],
  );
  const googleDirectionsUrl = useMemo(
    () =>
      origin
        ? mapsDirectionsEmbedUrl(origin, {
            lat: destination?.lat ?? null,
            lng: destination?.lng ?? null,
            query: destinationLabel,
          })
        : '',
    [origin, destination, destinationLabel],
  );
  const googleUrl = origin ? googleDirectionsUrl : googlePlaceUrl;
  const useGoogle = Boolean(googleUrl);

  const originPoint = isMapPoint(origin) ? origin : geocodedOrigin;
  const originText = typeof origin === 'string' ? origin : null;

  // --- Géocodage du point de départ saisi manuellement (Nominatim) -------
  useEffect(() => {
    if (useGoogle || !originText) {
      setGeocodedOrigin(null);
      setOriginGeocodeFailed(false);
      return;
    }
    let cancelled = false;
    setOriginGeocodeFailed(false);
    setGeocodedOrigin(null);
    fetch(nominatimSearchUrl(originText), { headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error('Géocodage indisponible');
        const data = (await response.json()) as Array<{ lat?: string; lon?: string }>;
        const first = data[0];
        const lat = first?.lat ? Number(first.lat) : NaN;
        const lng = first?.lon ? Number(first.lon) : NaN;
        if (cancelled) return;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setGeocodedOrigin({ lat, lng });
        } else {
          setOriginGeocodeFailed(true);
        }
      })
      .catch(() => {
        if (!cancelled) setOriginGeocodeFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [useGoogle, originText]);

  // --- Mode OpenStreetMap / Leaflet (sans clé Google) -----------------------
  useEffect(() => {
    if (useGoogle) return;
    const container = containerRef.current;
    if (!container) return;

    let map = mapRef.current;
    if (!map) {
      map = L.map(container, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    setRouteInfo(null);

    const points: L.LatLngExpression[] = [];

    if (destination) {
      L.marker([destination.lat, destination.lng], { icon: destinationIcon })
        .bindPopup(`<strong>${escapeHtml(destinationLabel)}</strong>`)
        .addTo(layer);
      points.push([destination.lat, destination.lng]);
    }

    if (originPoint) {
      L.marker([originPoint.lat, originPoint.lng], { icon: originIcon })
        .bindPopup(`<strong>${escapeHtml(originLabel)}</strong><br/>${originPoint.lat.toFixed(5)}, ${originPoint.lng.toFixed(5)}`)
        .addTo(layer);
      L.circle([originPoint.lat, originPoint.lng], {
        radius: 60,
        color: '#2563eb',
        weight: 1,
        fillOpacity: 0.12,
      }).addTo(layer);
      points.push([originPoint.lat, originPoint.lng]);
    }

    if (destination && originPoint) {
      setRouteStatus('loading');
      const controller = new AbortController();
      fetch(osrmRouteUrl(originPoint, destination), { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error('OSRM indisponible');
          const data = (await response.json()) as {
            code?: string;
            routes?: Array<{
              geometry?: { coordinates?: Array<[number, number]> };
              distance?: number;
              duration?: number;
            }>;
          };
          const route = data.routes?.[0];
          const coords = route?.geometry?.coordinates;
          if (data.code !== 'Ok' || !coords || coords.length < 2) {
            throw new Error('Itinéraire introuvable');
          }
          const latLngs = coords.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);
          L.polyline(latLngs, { color: '#2563eb', weight: 5, opacity: 0.85 }).addTo(layer);
          if (typeof route?.distance === 'number' && typeof route?.duration === 'number') {
            setRouteInfo({
              distanceKm: route.distance / 1000,
              durationMin: Math.max(1, Math.round(route.duration / 60)),
            });
          }
          setRouteStatus('idle');
          map?.fitBounds(L.latLngBounds(latLngs), { padding: [32, 32] });
        })
        .catch((error: unknown) => {
          if ((error as Error)?.name === 'AbortError') return;
          setRouteStatus('error');
          map?.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
        });
      return () => controller.abort();
    }

    if (points.length === 1) {
      map.setView(points[0], 15);
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    } else {
      // Aucune coordonnée connue : centrer sur Brazzaville par défaut.
      map.setView([-4.2634, 15.2429], 12);
    }
    setRouteStatus('idle');
    // `points` est reconstruit à chaque rendu utile ; on dépend des valeurs primitives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useGoogle, destination?.lat, destination?.lng, originPoint?.lat, originPoint?.lng, destinationLabel, originLabel]);

  // Recentrer la carte quand le conteneur devient visible / change de taille.
  useEffect(() => {
    if (useGoogle || !mapRef.current) return;
    const t = window.setTimeout(() => mapRef.current?.invalidateSize(), 60);
    return () => window.clearTimeout(t);
  }, [useGoogle, origin, destination]);

  if (useGoogle) {
    return (
      <iframe
        key={origin ? 'google-route' : 'google-place'}
        title={`Carte — ${destinationLabel}`}
        src={googleUrl}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className={cn('w-full border-t border-border', heightClassName, className)}
      />
    );
  }

  return (
    <div className={cn('relative border-t border-border', className)}>
      <div ref={containerRef} className={cn('z-0 w-full', heightClassName)} aria-label={`Carte — ${destinationLabel}`} />
      {originText && (
        <p className="flex items-center gap-1.5 border-t border-border bg-primary/5 px-4 py-2 text-xs font-medium text-primary md:px-6">
          <Navigation className="h-3.5 w-3.5 shrink-0" />
          {originGeocodeFailed
            ? `Point de départ « ${originText} » introuvable sur la carte : vérifiez l’adresse, ou utilisez « Ouvrir dans Google Maps » pour le trajet détaillé.`
            : `Itinéraire calculé depuis « ${originText} » jusqu’à l’annonce.`}
        </p>
      )}
      {originPoint && routeStatus === 'loading' && (
        <p className="border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground md:px-6">
          Calcul de l’itinéraire depuis votre position…
        </p>
      )}
      {originPoint && routeInfo && (
        <p className="flex items-center gap-1.5 border-t border-border bg-primary/5 px-4 py-2 text-xs font-medium text-primary md:px-6">
          <Navigation className="h-3.5 w-3.5 shrink-0" />
          Itinéraire : {formatDistance(routeInfo.distanceKm)} · environ {routeInfo.durationMin} min en voiture, depuis votre position jusqu’à l’annonce.
        </p>
      )}
      {originPoint && routeStatus === 'error' && (
        <p className="border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground md:px-6">
          Itinéraire routier momentanément indisponible : les deux points sont affichés sur la carte, utilisez « Ouvrir dans Google Maps » pour le trajet détaillé.
        </p>
      )}
      {!destination && !originPoint && !originText && (
        <p className="border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground md:px-6">
          Position approximative de l’annonce. Touchez « Itinéraire » pour afficher votre position et le trajet.
        </p>
      )}
    </div>
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
}
