import { Wine } from 'lucide-react';
import { Link } from 'react-router-dom';

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-2xl text-white shadow-[0_10px_20px_-10px_rgba(91,42,134,0.9)]"
      style={{ width: size, height: size, background: 'linear-gradient(135deg, #5B2A86 0%, #8B4FD1 100%)' }}
    >
      <Wine size={Math.round(size * 0.52)} strokeWidth={2.2} />
    </span>
  );
}

export function Logo({ light = false, compact = false, to = '/' }: { light?: boolean; compact?: boolean; to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="Rapid Mandhu home">
      <BrandMark size={compact ? 36 : 42} />
      <span className="leading-none">
        <span className={`block font-display text-[22px] font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
          Rapid <span className={light ? 'text-[#ffb18f]' : 'text-brand'}>Mandhu</span>
        </span>
        {!compact && (
          <span className={`mt-1 block text-[10px] font-bold uppercase tracking-[0.16em] ${light ? 'text-white/60' : 'text-muted'}`}>
            Drinks at your door
          </span>
        )}
      </span>
    </Link>
  );
}
