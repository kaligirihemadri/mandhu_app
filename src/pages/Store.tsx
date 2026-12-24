import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Clock, MapPin, ShoppingBag, Star, StoreIcon, TriangleAlert } from 'lucide-react';
import type { HomeData } from '../../shared/types';
import { CATEGORIES, money } from '../../shared/types';
import { formatKm } from '../../shared/geo';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { initials, servicePauseReason } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { CartPanel } from '../components/CartPanel';
import { CartBar } from '../components/CartBar';
import { ProductCard } from '../components/ProductCard';
import { BottleArt } from '../components/BottleArt';
import { EmptyState, ErrorState, PageSkeleton } from '../components/ui';

export function StorePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { count, openSheet } = useCart();
  const [category, setCategory] = useState('all');
  const { data, error, loading, refresh, setData } = usePoll<HomeData>(
    `home:${user?.id ?? 'none'}`,
    () => api<HomeData>('/api/home'),
    5000,
  );

  useEffect(() => {
    const onAddresses = () => { void refresh(); };
    window.addEventListener('br-addresses-changed', onAddresses);
    return () => window.removeEventListener('br-addresses-changed', onAddresses);
  }, [refresh]);

  const shop = data?.shops.find((s) => s.id === id);
  const paused = servicePauseReason(data?.rules);

  const categories = useMemo(() => {
    if (!shop) return [];
    return CATEGORIES.filter((c) => shop.products.some((p) => p.category === c.id)).map((c) => ({
      ...c,
      count: shop.products.filter((p) => p.category === c.id).length,
    }));
  }, [shop]);

  const products = useMemo(() => {
    if (!shop) return [];
    return shop.products
      .filter((p) => category === 'all' || p.category === category)
      .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0) || a.brandName.localeCompare(b.brandName) || a.sizeMl - b.sizeMl);
  }, [shop, category]);

  const customHeader = (
    <>
      <button onClick={() => navigate(-1)} className="icon-btn !h-10 !w-10" aria-label="Go back">
        <ArrowLeft size={19} />
      </button>
      <span className="min-w-0 flex-1 truncate text-center text-sm font-extrabold">{shop?.name ?? 'Shop'}</span>
      <button onClick={openSheet} className="icon-btn relative !h-10 !w-10" aria-label="Open cart">
        <ShoppingBag size={18} />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-accent px-1 text-[10px] font-extrabold text-white">
            {count}
          </span>
        )}
      </button>
    </>
  );

  if (loading && !data) {
    return (
      <AppShell pageTitle="Shop" mobileHeader={customHeader} bottomSpace="cart">
        <PageSkeleton cards={4} />
      </AppShell>
    );
  }
  if (error && !data) {
    return (
      <AppShell pageTitle="Shop" mobileHeader={customHeader}>
        <ErrorState message={error.message} onRetry={() => void refresh()} />
      </AppShell>
    );
  }
  if (!shop) {
    return (
      <AppShell pageTitle="Shop" mobileHeader={customHeader}>
        <EmptyState icon={StoreIcon} title="Shop not found" text="This shop may be unavailable. Go back and pick another nearby shop." action={<Link to="/" className="btn-primary">Browse shops</Link>} />
      </AppShell>
    );
  }

  const updateAddresses = (list: HomeData['addresses']) => {
    setData((prev) => (prev ? { ...prev, addresses: list } : prev));
  };

  return (
    <AppShell pageTitle={shop.name} pageSubtitle={`${shop.area} · ${shop.etaMins} min · ${formatKm(shop.distanceKm)} away`} mobileHeader={customHeader} bottomSpace="cart">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {/* Shop banner */}
          <section
            className="relative mb-4 overflow-hidden rounded-[28px] p-5 text-white shadow-[var(--shadow-float)] lg:p-7"
            style={{ background: `linear-gradient(130deg, ${shop.color} 0%, ${shop.color}cf 58%, #2b1542 100%)` }}
          >
            {shop.photoUrl && (
              <>
                <img src={shop.photoUrl} alt={`${shop.name} shop photo`} className="absolute inset-0 h-full w-full object-cover opacity-45" />
                <span className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/15 to-black/10" />
              </>
            )}
            <span className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
            <span className="absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-accent/20 blur-3xl" />
            <div className="relative flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide backdrop-blur">
                  {shop.isOpen ? <><span className="h-1.5 w-1.5 rounded-full bg-[#7dffa8] animate-soft-pulse" /> Open now</> : 'Closed now'}
                </span>
                <h1 className="mt-2.5 font-display text-[26px] font-extrabold leading-tight lg:text-[34px]">{shop.name}</h1>
                <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-white/75 sm:text-sm">
                  <MapPin size={15} className="mt-0.5 shrink-0" /> {shop.address}
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 backdrop-blur"><Star size={13} className="fill-amber-300 text-amber-300" /> {shop.rating.toFixed(1)}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 backdrop-blur"><Clock size={13} /> {shop.etaMins} min</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 backdrop-blur">{formatKm(shop.distanceKm)} away</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 backdrop-blur"><BadgeCheck size={13} /> Licence verified</span>
                </div>
              </div>
              {!shop.photoUrl && (
                <div className="hidden shrink-0 items-end sm:flex">
                  <div className="rounded-3xl bg-white/10 p-2.5 backdrop-blur" style={{ transform: 'rotate(-7deg)' }}>
                    <BottleArt category={shop.products[1]?.category ?? 'beer'} label={shop.name} className="h-24 w-16 lg:h-28 lg:w-20" />
                  </div>
                  <div className="rounded-3xl bg-white/15 p-3 backdrop-blur" style={{ transform: 'translateY(-8px)' }}>
                    <BottleArt category={shop.products[0]?.category ?? 'whisky'} label={shop.name} className="h-28 w-20 lg:h-36 lg:w-24" />
                  </div>
                </div>
              )}
              <span className="absolute -bottom-8 left-2 -z-0 font-display text-[120px] font-extrabold leading-none text-white/[0.06]" aria-hidden="true">{initials(shop.name)}</span>
            </div>
          </section>

          {!shop.isOpen && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-warn/20 bg-warn-soft px-4 py-3 text-sm font-semibold leading-relaxed text-warn">
              <TriangleAlert size={17} className="mt-0.5 shrink-0" /> This shop is closed right now. You can browse the menu, but ordering opens when the shop goes online.
            </div>
          )}
          {shop.isOpen && paused && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-warn/20 bg-warn-soft px-4 py-3 text-sm font-semibold leading-relaxed text-warn">
              <TriangleAlert size={17} className="mt-0.5 shrink-0" /> {paused}
            </div>
          )}

          {/* Category filter */}
          <div className="hide-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
            <button type="button" onClick={() => setCategory('all')} className={`chip ${category === 'all' ? 'chip-active' : ''}`}>
              All bottles <span className="opacity-70">{shop.products.length}</span>
            </button>
            {categories.map((c) => (
              <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={`chip ${category === c.id ? 'chip-active' : ''}`}>
                {c.label} <span className="opacity-70">{c.count}</span>
              </button>
            ))}
          </div>

          {/* Products */}
          {products.length === 0 ? (
            <EmptyState title="No bottles in this category" text="Try another category to see what this shop has in stock." action={<button className="btn-secondary !min-h-11 text-sm" onClick={() => setCategory('all')}>Show all bottles</button>} />
          ) : (
            <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4 xl:grid-cols-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={{ ...p, shopName: shop.name }} disabled={!shop.isOpen} />
              ))}
            </div>
          )}

          <p className="mt-6 text-center text-[11px] leading-relaxed text-muted lg:hidden">
            Prices include MRP. Delivery ₹40 + platform fee ₹10 at checkout. 21+ only, ID at door.
          </p>
        </div>

        {/* Desktop cart rail */}
        <aside className="sticky top-[92px] hidden lg:block">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Your cart</h2>
            <span className="badge bg-brand-soft text-brand">{count} {count === 1 ? 'bottle' : 'bottles'}</span>
          </div>
          <div className="card p-4">
            <CartPanel
              addresses={data?.addresses ?? []}
              rules={data?.rules ?? null}
              onAddressesChange={updateAddresses}
              onPlaced={(orderId) => navigate(`/track/${orderId}`)}
            />
          </div>
          <div className="mt-3 rounded-2xl border border-line bg-white/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
            <strong className="text-ink">Delivery from {shop.name}.</strong> Item total is calculated by the server at checkout. Stock is checked again when you place the order.
          </div>
        </aside>
      </div>

      <CartBar />
    </AppShell>
  );
}
