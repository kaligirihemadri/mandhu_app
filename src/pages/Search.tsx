import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import type { HomeData } from '../../shared/types';
import { CATEGORIES } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { AppShell } from '../components/AppShell';
import { CartBar } from '../components/CartBar';
import { ProductCard } from '../components/ProductCard';
import { ShopCard } from '../components/ShopCard';
import { EmptyState, ErrorState, PageSkeleton } from '../components/ui';

const EMOJI: Record<string, string> = {
  whisky: '🥃', rum: '🥃', vodka: '🍸', brandy: '🥃', gin: '🍸', wine: '🍷', beer: '🍺',
};

export function SearchPage() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const { data, error, loading, refresh } = usePoll<HomeData>(
    `home:${user?.id ?? 'none'}`,
    () => api<HomeData>('/api/home'),
    8000,
  );

  const shopMap = useMemo(() => new Map((data?.shops ?? []).map((s) => [s.id, s])), [data]);

  const q = query.trim().toLowerCase();
  const matchedShops = useMemo(() => {
    if (!data) return [];
    if (!q) return [];
    return data.shops.filter((s) =>
      s.name.toLowerCase().includes(q) || s.area.toLowerCase().includes(q) || s.address.toLowerCase().includes(q),
    );
  }, [data, q]);

  const products = useMemo(() => {
    if (!data) return [];
    return data.shops.flatMap((shop) =>
      shop.products
        .filter((p) => category === 'all' || p.category === category)
        .filter((p) => {
          if (!q) return true;
          const hay = `${p.brandName} ${p.category} ${p.sizeMl} ${shop.name} ${shop.area}`.toLowerCase();
          return q.split(/\s+/).every((word) => hay.includes(word));
        })
        .map((p) => ({ ...p, shopName: shop.name, shopOpen: shop.isOpen })),
    ).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.brandName.localeCompare(b.brandName));
  }, [data, q, category]);

  return (
    <AppShell pageTitle="Search" pageSubtitle="Find a bottle, brand or shop" bottomSpace="cart">
      <div className="mx-auto max-w-6xl">
        <div className="relative">
          <SearchIcon size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand" />
          <input
            className="input !min-h-[56px] !rounded-2xl !pl-12 !pr-12 text-[15px] shadow-[var(--shadow-soft)]"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search whisky, Royal Stag, beer, Madhapur…"
            aria-label="Search bottles and shops"
            autoComplete="off"
          />
          {query && (
            <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-page" aria-label="Clear search">
              <X size={18} />
            </button>
          )}
        </div>

        <div className="hide-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
          <button type="button" onClick={() => setCategory('all')} className={`chip ${category === 'all' ? 'chip-active' : ''}`}>All</button>
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={`chip ${category === c.id ? 'chip-active' : ''}`}>
              <span aria-hidden="true">{EMOJI[c.id]}</span> {c.label}
            </button>
          ))}
        </div>

        {loading && !data ? (
          <div className="mt-5"><PageSkeleton cards={4} /></div>
        ) : error && !data ? (
          <div className="mt-5"><ErrorState message={error.message} onRetry={() => void refresh()} /></div>
        ) : (
          <>
            {q && matchedShops.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-3 font-display text-xl font-bold">Shops matching “{query.trim()}”</h2>
                <div className="grid gap-3 lg:grid-cols-2">
                  {matchedShops.map((s) => <ShopCard key={s.id} shop={s} />)}
                </div>
              </section>
            )}

            <section className="mt-6">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold lg:text-2xl">
                    {q ? 'Bottles' : category === 'all' ? 'All bottles' : `${CATEGORIES.find((c) => c.id === category)?.label} bottles`}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">{products.length} result{products.length === 1 ? '' : 's'} across nearby shops</p>
                </div>
              </div>

              {products.length === 0 ? (
                <EmptyState
                  icon={SearchIcon}
                  title="No bottles found"
                  text="Try a brand name like Royal Stag or Old Monk, or clear the category filter."
                  action={<button className="btn-secondary !min-h-11 text-sm" onClick={() => { setQuery(''); setCategory('all'); }}>Clear search</button>}
                />
              ) : (
                <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
                  {products.map((p) => (
                    <ProductCard key={p.id} product={{ ...p, shopName: p.shopName }} disabled={!p.shopOpen} />
                  ))}
                </div>
              )}
            </section>

            {!q && matchedShops.length === 0 && (
              <p className="mt-6 text-center text-sm text-muted">
                Looking for a shop? <Link to="/" className="font-bold text-brand underline underline-offset-2">See all shops near you</Link>
              </p>
            )}
          </>
        )}
      </div>
      <CartBar />
    </AppShell>
  );
}
