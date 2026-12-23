export interface LatLng {
  lat: number;
  lng: number;
}

export const DEFAULT_CENTER: LatLng = { lat: 17.4483, lng: 78.3915 };

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Demo ETA: city speed of about 20 km/h plus handover time. */
export function travelMins(km: number): number {
  return Math.max(3, Math.round((km / 20) * 60 + 2));
}

export function formatKm(km: number): string {
  if (!Number.isFinite(km)) return '—';
  return km < 1 ? `${Math.max(50, Math.round(km * 1000 / 10) * 10)} m` : `${km.toFixed(1)} km`;
}

export function interpolate(a: LatLng, b: LatLng, t: number): LatLng {
  const k = Math.max(0, Math.min(1, t));
  return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
}
