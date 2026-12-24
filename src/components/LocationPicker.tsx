import { useState } from 'react';
import { CheckCircle2, LocateFixed, MapPin, TriangleAlert } from 'lucide-react';
import { Spinner } from './ui';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export function LocationPicker({
  label = 'Shop location',
  hint = 'We use this pin to show your shop to nearby customers and calculate delivery distance.',
  value,
  onChange,
}: {
  label?: string;
  hint?: string;
  value: GeoPoint | null;
  onChange: (point: GeoPoint) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const locate = () => {
    setError('');
    if (!('geolocation' in navigator)) {
      setError('This browser does not support location. Use a phone with location enabled.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === 1
            ? 'Location permission is off. Allow location access for this site and try again.'
            : 'Could not get your current location. Move to an open area and try again.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  return (
    <div>
      <span className="label">{label} *</span>
      <div className={`rounded-2xl border p-3.5 ${value ? 'border-success/35 bg-success-soft/40' : 'border-line bg-page/50'}`}>
        <div className="flex items-center gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${value ? 'bg-success-soft text-success' : 'bg-white text-brand'} shadow-sm`}>
            {value ? <CheckCircle2 size={20} /> : <MapPin size={20} />}
          </span>
          <div className="min-w-0 flex-1">
            {value ? (
              <>
                <p className="text-sm font-extrabold text-success">Location captured</p>
                <p className="mt-0.5 text-[11px] font-semibold text-muted">{value.lat.toFixed(5)}, {value.lng.toFixed(5)}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-extrabold">Allow live location access</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">Tap the button and allow location when your browser asks.</p>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={locate}
            disabled={locating}
            className="btn-secondary !min-h-10 shrink-0 px-3 text-xs disabled:opacity-50"
          >
            {locating ? <Spinner className="h-4 w-4" /> : <LocateFixed size={15} />} {value ? 'Update' : 'Use my location'}
          </button>
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-muted">{hint}</p>
        {error && (
          <p className="mt-2 flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-[11px] font-semibold leading-relaxed text-danger" role="alert">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}
      </div>
    </div>
  );
}
