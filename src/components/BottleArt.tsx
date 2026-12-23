import { useId } from 'react';
import { categoryInfo, type Category } from '../../shared/types';

function shortLabel(name: string): string {
  const words = name.replace(/['’]/g, '').split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function BottleArt({
  category,
  label,
  className = '',
}: {
  category: Category;
  label: string;
  className?: string;
}) {
  const info = categoryInfo(category);
  const id = useId().replace(/:/g, '');
  const grad = `bottle-${id}`;
  const shine = `shine-${id}`;
  return (
    <svg viewBox="0 0 80 132" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={info.from} />
          <stop offset="55%" stopColor={info.color} />
          <stop offset="100%" stopColor={info.to} />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* cap */}
      <rect x="31" y="3" width="18" height="12" rx="3" fill={info.to} />
      <rect x="31" y="3" width="7" height="12" rx="3" fill="#ffffff" opacity="0.22" />
      {/* neck + shoulders + body */}
      <path
        d="M32 14 h16 v20 c0 7 14 14 14 31 v51 a10 10 0 0 1 -10 10 h-24 a10 10 0 0 1 -10 -10 v-51 c0 -17 14 -24 14 -31 z"
        fill={`url(#${grad})`}
      />
      {/* glass shine */}
      <path d="M32 15 h6 v21 c0 7 -9 13 -9 29 v48 h-5 v-48 c0 -16 8 -22 8 -29 z" fill={`url(#${shine})`} />
      {/* label */}
      <rect x="22" y="70" width="36" height="32" rx="6" fill="#ffffff" fillOpacity="0.94" />
      <rect x="26" y="74" width="28" height="3" rx="1.5" fill={info.color} opacity="0.35" />
      <text
        x="40" y="90" textAnchor="middle" fontSize="13" fontWeight="800"
        fontFamily="Outfit, Plus Jakarta Sans, sans-serif" fill={info.to}
      >
        {shortLabel(label)}
      </text>
      <rect x="29" y="95" width="22" height="2.5" rx="1.25" fill={info.color} opacity="0.4" />
      {/* base shadow */}
      <ellipse cx="40" cy="127" rx="21" ry="3" fill="#1d1528" opacity="0.12" />
    </svg>
  );
}
