import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BadgeIndianRupee, Bike, ChevronRight, Clock, CreditCard, MapPin, PackageCheck,
  Search, ShieldCheck, ShoppingBag, Store, TriangleAlert, Wine,
} from 'lucide-react';
import type { HomeData, Order, OrderStatus } from '../../shared/types';
import { CATEGORIES, DEMO_ONLY_NOTICE, STATUS_LABELS, categoryInfo } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { greeting, initials, servicePauseReason, statusTone } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { CartPanel } from '../components/CartPanel';
import { CartBar } from '../components/CartBar';
import { ShopCard } from '../components/ShopCard';
import { InstallBanner } from '../components/InstallBanner';
import { ResumeButton } from '../components/ResumeModal';
import { EmptyState, ErrorState, PageSkeleton, SectionHeading } from '../components/ui';
import { BottleArt } from '../components/BottleArt';

const ACTIVE_ICON: Record<string, typeof Clock> = {
  PLACED: Clock, ACCEPTED: Store, PACKED: PackageCheck, RIDER_ASSIGNED: Bike, PICKED_UP: Bike, ARRIVED: MapPin,
};

function ActiveOrderCard({ order }: { order: Order }) {
  const Icon = ACTIVE_ICON[order.status] ?? Clock;
  return (
    <Link to={`/track/${order.id}`} className="card group flex items-center gap-3.5 border-accent/25 bg-gradient-to-r from-white to-accent-soft/50 p-3.5 transition hover:shadow-[var(--shadow-float)] lg:p-4">
      <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
        <Icon size={22} />
        <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-success" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-accent">Live order</span>
          <span className={`badge ${statusTone(order.status as OrderStatus)}`}>{STATUS_LABELS[order.status]}</span>
        </div>
        <p className="mt-1 truncate text-[15px] font-extrabold">{order.shopName}</p>
        <p className="truncate text-xs font-medium text-muted">
          {order.etaMins === 0 ? 'Rider is at your door' : order.etaMins ? `About ${order.etaMins} min away` : 'Preparing your order'} · {order.items.length} item{order.items.length === 1 ? '' : 's'}
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-brand shadow-sm">
        Track <ChevronRight size={15} className="transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

const RADIUS_OPTIONS = [
  { id: 'all', label: 'Any distance' },
  { id: '3', label: 'Under 3 km' },
  { id: '5', label: 'Under 5 km' },
  { id: '10', label: 'Under 10 km' },
] as const;

export function HomePage() {
  const { user } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const [category, setCategory] = useState('all');
  const [area, setArea] = useState('all');
  const [radius, setRadius] = useState('all');
  const { data, error, loading, refresh, setData } = usePoll<HomeData>(
    `home:${user?.id ?? 'none'}`,
    () => api<HomeData>('/api/home'),
    4000,
  );

  useEffect(() => {
    const onAddresses = () => { void refresh(); };
    window.addEventListener('br-addresses-changed', onAddresses);
    return () => window.removeEventListener('br-addresses-changed', onAddresses);
  }, [refresh]);

  const paused = servicePauseReason(data?.rules);
  const address = data?.addresses[0];
  const activeOrder = data?.activeOrders[0];

  const areas = useMemo(
    () => [...new Set((data?.shops ?? []).map((s) => s.area).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [data],
  );

  // Ignore a saved area that is no longer in the shop list, so the filter cannot get stuck.
  const areaFilter = area !== 'all' && areas.includes(area) ? area : 'all';
  const hasFilter = category !== 'all' || areaFilter !== 'all' || radius !== 'all';
  const clearFilters = () => { setCategory('all'); setArea('all'); setRadius('all'); };

  const shops = useMemo(() => {
    if (!data) return [];
    const list = data.shops.filter((s) =>
      (category === 'all' || s.products.some((p) => p.category === category)) &&
      (areaFilter === 'all' || s.area === areaFilter) &&
      (radius === 'all' || s.distanceKm <= Number(radius)),
    );
    return [...list].sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.distanceKm - b.distanceKm);
  }, [data, category, areaFilter, radius]);

  const updateAddresses = (list: HomeData['addresses']) => {
    setData((prev) => (prev ? { ...prev, addresses: list } : prev));
  };

  if (loading && !data) {
    return (
      <AppShell pageTitle="Home" pageSubtitle="Order from nearby wine shops" mobileHeader={false} bottomSpace="cart">
        <div className="pt-2"><PageSkeleton cards={4} /></div>
      </AppShell>
    );
  }
  if (error && !data) {
    return (
      <AppShell pageTitle="Home" pageSubtitle="Order from nearby wine shops" mobileHeader={false}>
        <ErrorState message={error.message} onRetry={() => void refresh()} />
      </AppShell>
    );
  }
  if (!data) return null;

  const openCount = data.shops.filter((s) => s.isOpen).length;
  const shownOpenCount = shops.filter((s) => s.isOpen).length;
  const shownShopCount = hasFilter ? `${shops.length} of ${data.shops.length} shops` : `${data.shops.length} shops`;

  return (
    <AppShell pageTitle="Home" pageSubtitle={`Delivering to ${address?.label ?? 'your area'} · ${openCount} shops open`} mobileHeader={false} bottomSpace="cart">
      {/* Install app prompt */}
      <div className="mb-4 flex justify-end"><InstallBanner /></div>

      {/* Demo-only notice */}
      <div className="mb-4 flex flex-wrap items-start gap-3 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3.5 text-sm font-semibold leading-relaxed text-danger">
        <TriangleAlert size={18} className="mt-0.5 shrink-0" />
        <span className="min-w-0 flex-1">
          <strong>Demo only. Orders are disabled.</strong> I blocked order placement because selling alcohol without a valid licence is illegal. This app is a concept project. It does not sell or deliver alcohol. Alcohol is harmful to health.
        </span>
      </div>

      {/* Mobile location row */}
      <div className="mb-4 flex items-center justify-between gap-3 lg:hidden">
        <Link to="/profile" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-white text-brand shadow-sm">
            <MapPin size={20} />
          </span>
          <span className="min-w-0">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">Delivering to</span>
            <span className="flex items-center gap-1 text-sm font-extrabold">
              <span className="truncate">{address ? `${address.label} · ${address.line}` : 'Set your delivery address'}</span>
              <ChevronRight size={14} className="shrink-0 text-muted" />
            </span>
          </span>
        </Link>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">
          {initials(user?.name ?? 'You')}
        </span>
      </div>

      {/* Desktop greeting row */}
      <div className="mb-5 hidden items-end justify-between gap-4 lg:flex">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">{greeting()}, {user?.name?.split(' ')[0]}</p>
          <h2 className="mt-1 font-display text-[34px] font-extrabold leading-tight">Choose a shop near you</h2>
        </div>
        <Link to="/profile" className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 shadow-sm transition hover:bg-page">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><MapPin size={18} /></span>
          <span className="text-left">
            <span className="block text-[10px] font-extrabold uppercase tracking-wide text-muted">Delivering to</span>
            <span className="block max-w-[260px] truncate text-sm font-bold">{address ? `${address.label} · ${address.line}` : 'Set your delivery address'}</span>
          </span>
          <ChevronRight size={16} className="text-muted" />
        </Link>
      </div>

      {paused && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-warn/20 bg-warn-soft px-4 py-3.5 text-sm font-semibold leading-relaxed text-warn">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" /> <span><strong>Ordering is paused:</strong> {paused}</span>
        </div>
      )}

      {/* Hero */}
      <section
        className="relative mb-5 overflow-hidden rounded-[30px] p-5 text-white shadow-[var(--shadow-float)] sm:p-7 lg:mb-6 lg:p-9"
        style={{ background: 'linear-gradient(125deg, #3d1b5e 0%, #5b2a86 50%, #8447c8 100%)' }}
      >
        <span className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <span className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-accent/25 blur-3xl" />
        <div className="relative flex items-center justify-between gap-6">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/80 backdrop-blur">
              <ShieldCheck size={13} /> 21+ only · ID check at door
            </span>
            <h1 className="mt-3.5 font-display text-[30px] font-extrabold leading-[1.06] text-balance sm:text-[38px] lg:text-[44px]">
              Drinks at your door, in minutes.
            </h1>
            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-white/72 sm:text-[15px]">
              Order from a nearby wine shop. Pay cash or UPI at delivery.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-white/90"><Clock size={14} /> 20–30 min</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-white/90"><BadgeIndianRupee size={14} /> ₹40 delivery</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-white/90"><CreditCard size={14} /> Cash / UPI</span>
            </div>
            <a href="#shops" className="mt-5 hidden min-h-11 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-extrabold text-brand shadow-lg transition hover:bg-white/90 lg:inline-flex">
              Browse shops <ArrowRight size={16} />
            </a>
          </div>
          <div className="relative hidden shrink-0 items-end gap-1 md:flex lg:gap-2">
            <div className="rounded-3xl bg-white/10 p-3 backdrop-blur-sm" style={{ transform: 'rotate(-8deg)' }}>
              <BottleArt category="beer" label="Kingfisher" className="h-24 w-16 lg:h-32 lg:w-20" />
            </div>
            <div className="rounded-3xl bg-white/15 p-3 backdrop-blur-sm lg:p-4" style={{ transform: 'translateY(-10px)' }}>
              <BottleArt category="whisky" label="Royal Stag" className="h-32 w-20 lg:h-44 lg:w-28" />
            </div>
            <div className="rounded-3xl bg-white/10 p-3 backdrop-blur-sm" style={{ transform: 'rotate(8deg)' }}>
              <BottleArt category="wine" label="Sula" className="h-24 w-16 lg:h-32 lg:w-20" />
            </div>
          </div>
        </div>
      </section>

      {activeOrder && <div className="mb-4"><ActiveOrderCard order={activeOrder} /></div>}

      {/* Search */}
      <button
        type="button"
        onClick={() => navigate('/search')}
        className="mb-4 flex min-h-[54px] w-full items-center gap-3 rounded-2xl border border-line bg-white px-4 text-left shadow-[var(--shadow-soft)] transition hover:border-brand/30 hover:shadow-[var(--shadow-card)]"
      >
        <Search size={20} className="shrink-0 text-brand" />
        <span className="flex-1 text-sm font-semibold text-muted">Search whisky, beer, wine or shops</span>
        <span className="hidden rounded-lg bg-page px-2 py-1 text-[10px] font-bold text-muted sm:inline">Search</span>
      </button>

      {/* Categories */}
      <div className="hide-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
        <button type="button" onClick={() => setCategory('all')} className={`chip ${category === 'all' ? 'chip-active' : ''}`}>
          <ShoppingBag size={15} /> All
        </button>
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={`chip ${category === c.id ? 'chip-active' : ''}`}>
            {c.label}
          </button>
        ))}
      </div>

      {/* Area and distance filters */}
      <div className="mb-5 space-y-2">
        {areas.length > 1 && (
          <div className="hide-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
            <span className="shrink-0 text-xs font-extrabold uppercase tracking-wide text-muted">
              <MapPin size={13} className="mr-1 inline" />Area
            </span>
            <button type="button" onClick={() => setArea('all')} className={`chip ${areaFilter === 'all' ? 'chip-active' : ''}`}>All areas</button>
            {areas.map((a) => (
              <button key={a} type="button" onClick={() => setArea(a)} className={`chip ${areaFilter === a ? 'chip-active' : ''}`}>{a}</button>
            ))}
          </div>
        )}
        <div className="hide-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
          <span className="shrink-0 text-xs font-extrabold uppercase tracking-wide text-muted">
            <Clock size={13} className="mr-1 inline" />Distance
          </span>
          {RADIUS_OPTIONS.map((r) => (
            <button key={r.id} type="button" onClick={() => setRadius(r.id)} className={`chip ${radius === r.id ? 'chip-active' : ''}`}>{r.label}</button>
          ))}
        </div>
        {hasFilter && (
          <button type="button" onClick={clearFilters} className="text-xs font-extrabold text-brand underline underline-offset-2">
            Clear all filters
          </button>
        )}
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_370px]">
        <div className="min-w-0">
          <SectionHeading
            title="Shops near you"
            subtitle={`${shownOpenCount} open now · ${shownShopCount}`}
            action={category !== 'all' ? (
              <span className="badge" style={{ background: `${categoryInfo(category).color}18`, color: categoryInfo(category).color }}>
                {categoryInfo(category).label}
              </span>
            ) : undefined}
          />
          {shops.length === 0 ? (
            <EmptyState
              icon={Wine}
              title="No shops found"
              text="Try another area, distance or category."
            />
          ) : (
            <div className="stagger grid gap-3 lg:grid-cols-2 lg:gap-4" id="shops">
              {shops.map((shop) => <ShopCard key={shop.id} shop={shop} />)}
            </div>
          )}

          <div className="mt-7 hidden grid-cols-3 gap-4 lg:grid">
            {[
              { icon: Store, title: '1. Pick a shop', text: 'See open shops near you.' },
              { icon: ShoppingBag, title: '2. Add bottles', text: 'Pick brands and sizes. Stock is held when you order.' },
              { icon: Bike, title: '3. Pay and track', text: 'Pay cash or UPI at the door. Track your rider live.' },
            ].map((s) => (
              <div key={s.title} className="card-flat flex items-start gap-3 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><s.icon size={19} /></span>
                <div>
                  <p className="text-sm font-extrabold">{s.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{s.text}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-white p-4 sm:p-5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand">About this project</p>
              <p className="mt-1 font-display text-lg font-extrabold">Built by Kaligiri Hemadri</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                B.Tech CSE student · Pega Certified System Architect (CSA) · Winner, Government-Sponsored Hackathon 2026 (APSSDC &amp; District Collector, Chittoor) · 2nd prize, 24-Hour National-Level Hackathon, Gudur (2026).
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">I built this project to show my skills. I am open to job and internship opportunities.</p>
            </div>
            <ResumeButton />
          </div>

          <p className="mt-7 text-center text-[11px] leading-relaxed text-muted lg:hidden">
            21+ only. Show ID at the door. Never drink and drive.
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
              addresses={data.addresses}
              rules={data.rules}
              onAddressesChange={updateAddresses}
            />
          </div>
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand" />
            <span>21+ only. The rider checks your ID before payment and delivery code.</span>
          </div>
        </aside>
      </div>

      <CartBar />
    </AppShell>
  );
}
