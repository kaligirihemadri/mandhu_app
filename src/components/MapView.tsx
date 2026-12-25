import { useEffect, useRef } from 'react';
import L from 'leaflet';

interface Point {
  lat: number;
  lng: number;
}

interface MapViewProps {
  shop: Point & { name?: string };
  drop?: (Point & { label?: string }) | null;
  rider?: (Point & { label?: string }) | null;
  className?: string;
}

/* Plain text tooltip: shop names are user input and must never render as HTML. */
function textTooltip(text: string): HTMLElement {
  const span = document.createElement('span');
  span.textContent = text;
  return span;
}

function markerIcon(html: string, rider = false, size = 38): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="${rider ? 'map-marker-rider' : 'map-marker'}">${html}</div>`,
    iconSize: rider ? [42, 42] : [size, size],
    iconAnchor: rider ? [21, 21] : [size / 2, size / 2],
  });
}

export function MapView({ shop, drop, rider, className = '' }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const lastFitRef = useRef('');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [shop.lat, shop.lng],
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;
    layers.clearLayers();

    const shopPoint: [number, number] = [shop.lat, shop.lng];
    const dropPoint: [number, number] | null = drop ? [drop.lat, drop.lng] : null;
    const riderPoint: [number, number] | null = rider ? [rider.lat, rider.lng] : null;

    if (dropPoint) {
      L.polyline([shopPoint, dropPoint], {
        color: '#5B2A86', weight: 3, opacity: 0.65, dashArray: '5 9', lineCap: 'round',
      }).addTo(layers);
    }
    if (riderPoint && dropPoint) {
      L.polyline([riderPoint, dropPoint], {
        color: '#FF6B3D', weight: 3, opacity: 0.8, dashArray: '2 8', lineCap: 'round',
      }).addTo(layers);
    }

    L.marker(shopPoint, { icon: markerIcon('S'), title: shop.name ?? 'Shop' }).addTo(layers).bindTooltip(textTooltip(shop.name ?? 'Wine shop'), { direction: 'top', offset: [0, -18] });
    if (dropPoint) {
      L.marker(dropPoint, { icon: markerIcon('D'), title: drop?.label ?? 'Delivery address' }).addTo(layers).bindTooltip(textTooltip(drop?.label ?? 'Delivery address'), { direction: 'top', offset: [0, -18] });
    }
    if (riderPoint) {
      L.marker(riderPoint, { icon: markerIcon('R', true), title: rider?.label ?? 'Rider', zIndexOffset: 1000 }).addTo(layers).bindTooltip(textTooltip(rider?.label ?? 'Rider'), { direction: 'top', offset: [0, -22] });
    }

    const fitKey = `${shop.lat},${shop.lng}|${drop?.lat ?? ''},${drop?.lng ?? ''}|${Boolean(rider)}`;
    if (lastFitRef.current !== fitKey) {
      lastFitRef.current = fitKey;
      const points: [number, number][] = [shopPoint];
      if (dropPoint) points.push(dropPoint);
      if (riderPoint) points.push(riderPoint);
      if (points.length === 1) {
        map.setView(shopPoint, 15, { animate: false });
      } else {
        map.fitBounds(L.latLngBounds(points), { padding: [42, 42], maxZoom: 15, animate: false });
      }
    }
  }, [shop.lat, shop.lng, shop.name, drop?.lat, drop?.lng, drop?.label, rider?.lat, rider?.lng, rider?.label]);

  return <div ref={containerRef} className={`z-0 h-72 w-full overflow-hidden rounded-3xl border border-line ${className}`} />;
}
