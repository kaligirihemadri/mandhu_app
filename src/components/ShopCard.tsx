import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Star } from 'lucide-react';
import type { Shop } from '../../shared/types';
import { categoryInfo, CATEGORIES } from '../../shared/types';
import { formatKm } from '../../shared/geo';
import { initials } from '../lib/format';
import { BottleArt } from './BottleArt';

export function ShopCard({ shop }: { shop: Shop }) {
  const cats = CATEGORIES.filter((c) => shop.products.some((p) => p.category === c.id && p.stock > 0)).slice(0, 3);
  return (
    <Link
      to={`/store/${shop.id}`}
      className={`card group block overflow-hidden p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)] lg:p-0 ${shop.isOpen ? '' : 'opacity-90'}`}
    >
      <div className="flex gap-3 lg:flex-col lg:gap-0">
        <div
          className="relative flex h-[104px] w-[96px] shrink-0 items-end justify-center overflow-hidden rounded-2xl lg:h-36 lg:w-full lg:rounded-none"
          style={{ background: `linear-gradient(140deg, ${shop.color} 0%, ${shop.color}c9 55%, #2b1542 100%)` }}
        >
          {shop.photoUrl ? (
            <>
              <img src={shop.photoUrl} alt={`${shop.name} shop photo`} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-black/10" />
            </>
          ) : (
            <>
              <span className="absolute -right-4 -top-5 h-20 w-20 rounded-full bg-white/10" />
              <span className="absolute left-0 top-0 font-display text-[68px] font-extrabold leading-none text-white/10 lg:text-[96px]">
                {initials(shop.name).slice(0, 1)}
              </span>
              <BottleArt category={shop.products[0]?.category ?? 'whisky'} label={shop.name} className="relative z-10 h-[86px] w-auto opacity-95 drop-shadow-xl transition duration-300 group-hover:scale-105 lg:h-28" />
              <BottleArt category={shop.products[1]?.category ?? 'wine'} label={shop.name} className="relative z-10 -ml-3 h-[66px] w-auto opacity-90 drop-shadow-xl lg:h-24" />
            </>
          )}
          <span className="absolute left-2 top-2 z-10 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide backdrop-blur">
            {shop.isOpen ? <span className="text-success">● Open</span> : <span className="text-muted">Closed</span>}
          </span>
          <span className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-extrabold text-ink backdrop-blur">
            <Star size={11} className="fill-amber-400 text-amber-400" /> {shop.rating.toFixed(1)}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center lg:p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 font-display text-[17px] font-bold leading-tight lg:text-lg">{shop.name}</h3>
          </div>
          <p className="mt-0.5 truncate text-xs font-medium text-muted">{shop.area}, Hyderabad</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink/70">
            <span className="inline-flex items-center gap-1"><Clock size={13} className="text-brand" /> {shop.etaMins} min</span>
            <span>{formatKm(shop.distanceKm)}</span>
            <span className="text-muted">· {shop.products.filter((p) => p.stock > 0).length} bottles</span>
          </div>
          <div className="mt-2 hidden flex-wrap gap-1.5 lg:flex">
            {cats.map((c) => (
              <span key={c.id} className="rounded-full bg-page px-2 py-0.5 text-[10px] font-bold text-muted">{c.label}</span>
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 lg:mt-3">
            <div className="flex gap-1 lg:hidden">
              {cats.slice(0, 2).map((c) => {
                const info = categoryInfo(c.id);
                return <span key={c.id} className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${info.color}18`, color: info.color }}>{c.label}</span>;
              })}
            </div>
            <span className={`inline-flex items-center gap-1 text-xs font-extrabold ${shop.isOpen ? 'text-brand' : 'text-muted'}`}>
              {shop.isOpen ? 'View shop' : 'Browse menu'} <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
