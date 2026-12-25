import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban, BadgeCheck, Building2, CalendarOff, CircleDollarSign, ClipboardList, Clock, Eye, FileWarning,
  LayoutDashboard, LogOut, Package, RefreshCw, ShieldCheck, ShoppingBag, Store, Tag, Users, Wallet,
  Bike, Plus, Undo2, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AdminOverview, Order, OrderStatus, Role, StateRules } from '../../shared/types';
import { money, STATUS_LABELS } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { formatDateTime, formatDay, initials, roleLabel, shortId, statusTone } from '../lib/format';
import { Logo } from '../components/Logo';
import { EmptyState, ErrorState, SectionHeading, Spinner, StatCard, ToggleSwitch } from '../components/ui';

type Tab = 'overview' | 'shops' | 'riders' | 'brands' | 'users' | 'orders' | 'reports' | 'rules';

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'shops', label: 'Shops', icon: Store },
  { id: 'riders', label: 'Riders', icon: Bike },
  { id: 'brands', label: 'Brands', icon: Tag },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'reports', label: 'Reports', icon: FileWarning },
  { id: 'rules', label: 'Rules', icon: ShieldCheck },
];

const ACTIVE_ORDER: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PACKED', 'RIDER_ASSIGNED', 'PICKED_UP', 'ARRIVED', 'DELIVERY_FAILED'];
const CANCELABLE: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PACKED', 'RIDER_ASSIGNED', 'PICKED_UP', 'ARRIVED', 'DELIVERY_FAILED'];

function statusBadge(status: string) {
  if (status === 'APPROVED') return 'bg-success-soft text-success';
  if (status === 'BLOCKED') return 'bg-danger-soft text-danger';
  return 'bg-warn-soft text-warn';
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card p-4 lg:p-5 ${className}`}>{children}</div>;
}

interface RulesForm {
  minAge: string; maxSpirit: string; maxBeer: string; openTime: string; closeTime: string; deliveryEnabled: boolean;
}

function rulesToForm(rules: StateRules): RulesForm {
  return {
    minAge: String(rules.minAge),
    maxSpirit: String(rules.maxSpirit),
    maxBeer: String(rules.maxBeer),
    openTime: rules.openTime,
    closeTime: rules.closeTime,
    deliveryEnabled: rules.deliveryEnabled,
  };
}

export function AdminPanel() {
  const { user, logout } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [rulesForm, setRulesForm] = useState<RulesForm | null>(null);
  const [dryDay, setDryDay] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'delivered'>('all');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api<AdminOverview>('/api/admin/overview');
      setData(res);
      setRulesForm((prev) => prev ?? rulesToForm(res.rules));
      setError('');
    } catch (e: any) {
      if (!silent) setError(e?.message ?? 'Could not load admin data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, okMessage: string) => {
    setBusy(key);
    try {
      await fn();
      show(okMessage, 'success');
      await load(true);
    } catch (e: any) {
      show(e?.message ?? 'Action failed. Try again.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const setStatus = (kind: 'shop' | 'rider' | 'brand', id: string, status: 'APPROVED' | 'BLOCKED' | 'PENDING', key: string, okMessage: string) =>
    run(key, () => api('/api/admin/approve', { method: 'POST', body: { kind, id, status } }), okMessage);

  const blockUser = (id: string, blocked: boolean) =>
    run(`user-${id}`, () => api(`/api/admin/users/${id}/block`, { method: 'PATCH', body: { blocked } }), blocked ? 'User blocked.' : 'User unblocked.');

  const cancelOrder = (id: string) =>
    run(`order-${id}`, () => api(`/api/admin/orders/${id}/cancel`, { method: 'POST', body: { reason: 'Cancelled by admin' } }), 'Order cancelled.');

  const settleOrder = (id: string, settled = true) =>
    run(`settle-${id}`, () => api(`/api/admin/orders/${id}/settle`, { method: 'POST', body: { settled } }), settled ? 'Order marked as settled.' : 'Settlement undone.');

  const resolveReport = (id: string, resolved: boolean) =>
    run(`report-${id}`, () => api(`/api/admin/reports/${id}/resolve`, { method: 'POST', body: { resolved } }), resolved ? 'Report resolved.' : 'Report reopened.');

  const saveRules = async () => {
    if (!rulesForm) return;
    setBusy('rules');
    try {
      const res = await api<{ rules: StateRules }>('/api/admin/rules', {
        method: 'PATCH',
        body: {
          minAge: Number(rulesForm.minAge),
          maxSpirit: Number(rulesForm.maxSpirit),
          maxBeer: Number(rulesForm.maxBeer),
          openTime: rulesForm.openTime,
          closeTime: rulesForm.closeTime,
          deliveryEnabled: rulesForm.deliveryEnabled,
        },
      });
      setRulesForm(rulesToForm(res.rules));
      show('Rules saved.', 'success');
      await load(true);
    } catch (e: any) {
      show(e?.message ?? 'Could not save the rules.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const addDryDay = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dryDay)) {
      show('Choose a valid date.', 'warning');
      return;
    }
    setBusy('dry-add');
    try {
      await api('/api/admin/dry-days', { method: 'POST', body: { day: dryDay } });
      setDryDay('');
      show('Dry day added.', 'success');
      await load(true);
    } catch (e: any) {
      show(e?.message ?? 'Could not add the dry day.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const removeDryDay = (day: string) =>
    run(`dry-${day}`, () => api(`/api/admin/dry-days/${day}`, { method: 'DELETE' }), 'Dry day removed.');

  const openTab = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const tabCounts: Record<Tab, number> = {
    overview: 0,
    shops: data?.stats.pendingShops ?? 0,
    riders: data?.stats.pendingRiders ?? 0,
    brands: data?.stats.pendingBrands ?? 0,
    users: 0,
    orders: data?.stats.activeOrders ?? 0,
    reports: data?.reports.filter((r) => r.status === 'OPEN').length ?? 0,
    rules: 0,
  };

  const orders = data?.orders ?? [];
  const shownOrders = orders.filter((o) =>
    orderFilter === 'all' ? true : orderFilter === 'active' ? ACTIVE_ORDER.includes(o.status) : o.status === 'DELIVERED',
  );

  return (
    <div className="min-h-dvh bg-page">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] flex-col border-r border-line bg-white lg:flex">
        <div className="flex items-center gap-2 px-6 pb-5 pt-6">
          <Logo to="/admin" />
        </div>
        <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl bg-brand-soft px-3.5 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white">{initials(user?.name ?? 'Admin')}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{user?.name ?? 'Admin'}</p>
            <p className="truncate text-[11px] font-semibold text-brand">Admin panel</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Admin navigation">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => openTab(t.id)}
              className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-3.5 text-left text-sm font-bold transition ${
                tab === t.id ? 'bg-brand text-white shadow-[0_10px_22px_-14px_rgba(91,42,134,0.9)]' : 'text-ink/70 hover:bg-page hover:text-ink'
              }`}
            >
              <t.icon size={20} strokeWidth={tab === t.id ? 2.4 : 2} />
              <span className="flex-1">{t.label}</span>
              {t.id !== 'overview' && tabCounts[t.id] > 0 && (
                <span className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-extrabold ${tab === t.id ? 'bg-white text-brand' : 'bg-accent text-white'}`}>
                  {tabCounts[t.id]}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="p-4">
          <button onClick={handleLogout} className="btn-secondary w-full !min-h-11 text-sm">
            <LogOut size={16} /> Log out
          </button>
        </div>
      </aside>

      <div className="min-w-0 lg:pl-[268px]">
        {/* Desktop top bar */}
        <header className="glass sticky top-0 z-20 hidden h-[72px] items-center justify-between gap-4 border-b border-line px-8 lg:flex">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[22px] font-bold leading-tight">{TABS.find((t) => t.id === tab)?.label}</h1>
            <p className="truncate text-[13px] text-muted">Rapid Mandhu admin · shops, riders, orders and state rules</p>
          </div>
          <button onClick={() => void load()} disabled={loading} className="btn-secondary !min-h-10 px-3 text-xs">
            {loading ? <Spinner className="h-4 w-4" /> : <RefreshCw size={14} />} Refresh
          </button>
        </header>

        {/* Mobile top bar */}
        <header className="glass sticky top-0 z-30 border-b border-line/70 lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <Logo compact to="/admin" />
            <div className="flex items-center gap-2">
              <span className="badge bg-brand-soft text-brand"><ShieldCheck size={12} /> Admin</span>
              <button onClick={handleLogout} className="icon-btn !h-10 !w-10" aria-label="Log out" title="Log out"><LogOut size={17} /></button>
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5" aria-label="Admin sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openTab(t.id)}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${tab === t.id ? 'bg-brand text-white' : 'bg-page text-muted'}`}
              >
                <t.icon size={14} /> {t.label}
                {t.id !== 'overview' && tabCounts[t.id] > 0 && <span className={`rounded-full px-1.5 text-[10px] font-extrabold ${tab === t.id ? 'bg-white text-brand' : 'bg-accent text-white'}`}>{tabCounts[t.id]}</span>}
              </button>
            ))}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 pb-12 pt-4 sm:px-6 lg:px-8 lg:pt-7">
          {error && !data ? (
            <ErrorState message={error} onRetry={() => void load()} />
          ) : loading && !data ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-20 w-full" />)}
              </div>
              <div className="skeleton h-56 w-full rounded-3xl" />
            </div>
          ) : data ? (
            <>
              {/* Overview */}
              {tab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
                    <StatCard label="Total orders" value={String(data.stats.totalOrders)} hint={`${data.stats.deliveredOrders} delivered`} icon={ShoppingBag} tone="brand" />
                    <StatCard label="Delivered value" value={money(data.stats.gmv)} hint="Items + fees" icon={CircleDollarSign} tone="green" />
                    <StatCard label="Active orders" value={String(data.stats.activeOrders)} hint="In progress now" icon={Clock} tone="amber" />
                    <StatCard label="Customers" value={String(data.stats.customers)} hint="Customer accounts" icon={Users} tone="blue" />
                    <StatCard label="Pending shops" value={String(data.stats.pendingShops)} hint="Waiting for approval" icon={Store} tone="brand" />
                    <StatCard label="Pending riders" value={String(data.stats.pendingRiders)} hint="Waiting for approval" icon={Bike} tone="accent" />
                    <StatCard label="Pending brands" value={String(data.stats.pendingBrands)} hint="Not approved yet" icon={Tag} tone="amber" />
                    <StatCard label="Open reports" value={String(data.reports.filter((r) => r.status === 'OPEN').length)} hint="Customer problems" icon={FileWarning} tone="blue" />
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                      <SectionHeading
                        title="Needs attention"
                        subtitle="Approvals and open reports"
                        action={<button onClick={() => { setRulesForm(rulesToForm(data.rules)); openTab('rules'); }} className="btn-secondary !min-h-9 px-3 text-xs">Open rules</button>}
                      />
                      <div className="mt-3 space-y-2">
                        {[
                          { label: 'Shops waiting for approval', value: data.stats.pendingShops, go: () => openTab('shops'), icon: Store },
                          { label: 'Riders waiting for approval', value: data.stats.pendingRiders, go: () => openTab('riders'), icon: Bike },
                          { label: 'Brands waiting for approval', value: data.stats.pendingBrands, go: () => openTab('brands'), icon: Tag },
                          { label: 'Open problem reports', value: data.reports.filter((r) => r.status === 'OPEN').length, go: () => openTab('reports'), icon: FileWarning },
                        ].map((row) => (
                          <button key={row.label} type="button" onClick={row.go} className="flex w-full items-center gap-3 rounded-2xl border border-line px-3.5 py-3 text-left transition hover:bg-page">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-page text-brand"><row.icon size={17} /></span>
                            <span className="flex-1 text-sm font-bold">{row.label}</span>
                            <span className={`badge ${row.value > 0 ? 'bg-warn-soft text-warn' : 'bg-success-soft text-success'}`}>{row.value}</span>
                          </button>
                        ))}
                      </div>
                    </Card>

                    <Card>
                      <SectionHeading title="Current state rules" subtitle={data.rules.stateName} action={<button onClick={() => openTab('rules')} className="btn-secondary !min-h-9 px-3 text-xs">Edit</button>} />
                      <div className="mt-3 grid grid-cols-2 gap-2.5 text-sm">
                        <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Delivery</p><p className="font-display text-lg font-extrabold">{data.rules.deliveryEnabled ? 'On' : 'Off'}</p></div>
                        <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Minimum age</p><p className="font-display text-lg font-extrabold">{data.rules.minAge}+</p></div>
                        <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Sale hours</p><p className="font-display text-lg font-extrabold">{data.rules.openTime}–{data.rules.closeTime}</p></div>
                        <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Order limits</p><p className="font-display text-lg font-extrabold">{data.rules.maxSpirit} / {data.rules.maxBeer}</p></div>
                      </div>
                      <p className="mt-3 text-[11px] leading-relaxed text-muted">Order limits are spirit or wine bottles / beer bottles per order. Dry days: {data.rules.dryDays.length ? data.rules.dryDays.map(formatDay).join(', ') : 'none'}.</p>
                    </Card>
                  </div>
                </div>
              )}

              {/* Shops */}
              {tab === 'shops' && (
                <div>
                  <SectionHeading title="Wine shops" subtitle={`${data.shops.length} shops · ${data.stats.pendingShops} pending`} />
                  {data.shops.length === 0 ? (
                    <EmptyState icon={Store} title="No shops yet" text="New shop sign-ups appear here." />
                  ) : (
                    <div className="grid gap-3 lg:grid-cols-2">
                      {data.shops.map((s) => (
                        <Card key={s.id}>
                          <div className="flex items-start gap-3">
                            {s.photoUrl ? (
                              <a href={s.photoUrl} target="_blank" rel="noreferrer" className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-page">
                                <img src={s.photoUrl} alt={`${s.name} shop`} className="h-full w-full object-cover" />
                              </a>
                            ) : (
                              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><Building2 size={24} /></span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate font-display text-lg font-extrabold leading-tight">{s.name}</h3>
                                <span className={`badge ${statusBadge(s.status ?? 'PENDING')}`}>{s.status ?? 'PENDING'}</span>
                                {s.isOpen && <span className="badge bg-success-soft text-success">Open</span>}
                              </div>
                              <p className="mt-0.5 text-xs text-muted">{s.area} · {s.address}</p>
                              <p className="mt-1 text-xs text-muted">Owner: <span className="font-semibold text-ink">{s.ownerName}</span> · +91 {s.ownerPhone}</p>
                              <p className="text-xs text-muted">Licence: <span className="font-semibold text-ink">{s.licenceNo}</span> · Phone: {s.phone ?? '—'}</p>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {s.licencePhotoUrl && (
                              <a href={s.licencePhotoUrl} target="_blank" rel="noreferrer" className="btn-secondary !min-h-9 px-3 text-xs"><Eye size={14} /> Licence photo</a>
                            )}
                            {s.photoUrl && (
                              <a href={s.photoUrl} target="_blank" rel="noreferrer" className="btn-secondary !min-h-9 px-3 text-xs"><Eye size={14} /> Shop photo</a>
                            )}
                            <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="btn-secondary !min-h-9 px-3 text-xs">Map</a>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                            {s.status !== 'APPROVED' && (
                              <button disabled={busy !== null} onClick={() => setStatus('shop', s.id, 'APPROVED', `shop-${s.id}`, 'Shop approved.')} className="btn-success !min-h-10 flex-1 px-3 text-xs">
                                {busy === `shop-${s.id}` ? <Spinner className="h-4 w-4" /> : <BadgeCheck size={15} />} Approve
                              </button>
                            )}
                            {s.status !== 'BLOCKED' && (
                              <button disabled={busy !== null} onClick={() => setStatus('shop', s.id, 'BLOCKED', `shop-${s.id}`, 'Shop blocked.')} className="btn-danger !min-h-10 flex-1 px-3 text-xs">
                                <Ban size={15} /> Block
                              </button>
                            )}
                            {s.status !== 'PENDING' && s.status !== 'APPROVED' && (
                              <button disabled={busy !== null} onClick={() => setStatus('shop', s.id, 'PENDING', `shop-${s.id}`, 'Shop set to pending.')} className="btn-secondary !min-h-10 px-3 text-xs">Set pending</button>
                            )}
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Riders */}
              {tab === 'riders' && (
                <div>
                  <SectionHeading title="Delivery riders" subtitle={`${data.riders.length} riders · ${data.stats.pendingRiders} pending`} />
                  {data.riders.length === 0 ? (
                    <EmptyState icon={Bike} title="No riders yet" text="New rider sign-ups appear here." />
                  ) : (
                    <div className="grid gap-3 lg:grid-cols-2">
                      {data.riders.map((r) => (
                        <Card key={r.userId}>
                          <div className="flex items-start gap-3">
                            {r.photoUrl ? (
                              <a href={r.photoUrl} target="_blank" rel="noreferrer" className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-page">
                                <img src={r.photoUrl} alt={`${r.name} photo`} className="h-full w-full object-cover" />
                              </a>
                            ) : (
                              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><Bike size={24} /></span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate font-display text-lg font-extrabold leading-tight">{r.name}</h3>
                                <span className={`badge ${statusBadge(r.status)}`}>{r.status}</span>
                                {r.isOnline && <span className="badge bg-success-soft text-success">Online</span>}
                              </div>
                              <p className="mt-0.5 text-xs text-muted">+91 {r.phone} · {r.deliveries} deliveries</p>
                              <p className="text-xs text-muted">Vehicle: <span className="font-semibold text-ink">{r.vehicleNo}</span> · DL: <span className="font-semibold text-ink">{r.dlNo}</span></p>
                              {r.dlPhotoUrl && (
                                <a href={r.dlPhotoUrl} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand underline underline-offset-2">View driving licence photo</a>
                              )}
                              {r.lat !== null && r.lng !== null && (
                                <a href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-brand underline underline-offset-2">Open last location</a>
                              )}
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                            {r.status !== 'APPROVED' && (
                              <button disabled={busy !== null} onClick={() => setStatus('rider', r.userId, 'APPROVED', `rider-${r.userId}`, 'Rider approved.')} className="btn-success !min-h-10 flex-1 px-3 text-xs">
                                {busy === `rider-${r.userId}` ? <Spinner className="h-4 w-4" /> : <BadgeCheck size={15} />} Approve
                              </button>
                            )}
                            {r.status !== 'BLOCKED' && (
                              <button disabled={busy !== null} onClick={() => setStatus('rider', r.userId, 'BLOCKED', `rider-${r.userId}`, 'Rider blocked.')} className="btn-danger !min-h-10 flex-1 px-3 text-xs">
                                <Ban size={15} /> Block
                              </button>
                            )}
                            {r.status !== 'APPROVED' && r.status !== 'PENDING' && (
                              <button disabled={busy !== null} onClick={() => setStatus('rider', r.userId, 'PENDING', `rider-${r.userId}`, 'Rider set to pending.')} className="btn-secondary !min-h-10 px-3 text-xs">Set pending</button>
                            )}
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Brands */}
              {tab === 'brands' && (
                <div>
                  <SectionHeading title="Brands" subtitle={`${data.brands.length} brands · ${data.stats.pendingBrands} not approved`} />
                  {data.brands.length === 0 ? (
                    <EmptyState icon={Tag} title="No brands yet" text="Brands added by shops appear here." />
                  ) : (
                    <div className="card overflow-hidden">
                      <div className="divide-y divide-line">
                        {data.brands.map((b) => (
                          <div key={b.id} className="flex items-center gap-3 px-4 py-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><Tag size={17} /></span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-extrabold">{b.name}</p>
                              <p className="text-xs capitalize text-muted">{b.category}</p>
                            </div>
                            <span className={`badge ${b.approved ? 'bg-success-soft text-success' : 'bg-warn-soft text-warn'}`}>{b.approved ? 'APPROVED' : 'PENDING'}</span>
                            {b.approved ? (
                              <button disabled={busy !== null} onClick={() => setStatus('brand', b.id, 'BLOCKED', `brand-${b.id}`, 'Brand blocked.')} className="btn-secondary !min-h-9 shrink-0 px-3 text-xs"><Ban size={14} /> Block</button>
                            ) : (
                              <button disabled={busy !== null} onClick={() => setStatus('brand', b.id, 'APPROVED', `brand-${b.id}`, 'Brand approved.')} className="btn-success !min-h-9 shrink-0 px-3 text-xs"><BadgeCheck size={14} /> Approve</button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Users */}
              {tab === 'users' && (
                <div>
                  <SectionHeading title="Users" subtitle={`${data.users.length} accounts`} />
                  {data.users.length === 0 ? (
                    <EmptyState icon={Users} title="No users yet" text="New sign-ups appear here." />
                  ) : (
                    <div className="card overflow-hidden">
                      <div className="divide-y divide-line">
                        {data.users.map((u) => (
                          <div key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-page text-xs font-extrabold text-brand">{initials(u.name)}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-extrabold">{u.name} {u.blocked && <span className="badge ml-1 bg-danger-soft text-danger">BLOCKED</span>}</p>
                              <p className="text-xs text-muted">+91 {u.phone} · {roleLabel(u.role as Role)} · joined {formatDateTime(u.createdAt)}</p>
                            </div>
                            {u.role !== 'admin' && (
                              <button
                                disabled={busy !== null}
                                onClick={() => blockUser(u.id, !u.blocked)}
                                className={`${u.blocked ? 'btn-secondary' : 'btn-danger'} !min-h-9 shrink-0 px-3 text-xs`}
                              >
                                {busy === `user-${u.id}` ? <Spinner className="h-4 w-4" /> : u.blocked ? <BadgeCheck size={14} /> : <Ban size={14} />}
                                {u.blocked ? 'Unblock' : 'Block'}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Orders */}
              {tab === 'orders' && (
                <div>
                  <SectionHeading title="Orders" subtitle={`${orders.length} recent orders`} />
                  <div className="mb-3 flex flex-wrap gap-2">
                    {([
                      { id: 'all', label: `All (${orders.length})` },
                      { id: 'active', label: `Active (${data.stats.activeOrders})` },
                      { id: 'delivered', label: `Delivered (${data.stats.deliveredOrders})` },
                    ] as const).map((f) => (
                      <button key={f.id} type="button" onClick={() => setOrderFilter(f.id)} className={`chip ${orderFilter === f.id ? 'chip-active' : ''}`}>{f.label}</button>
                    ))}
                  </div>
                  {shownOrders.length === 0 ? (
                    <EmptyState icon={ClipboardList} title="No orders here" text="Orders that match this filter appear here." />
                  ) : (
                    <div className="space-y-2.5">
                      {shownOrders.map((o: Order) => (
                        <Card key={o.id}>
                          <div className="flex flex-wrap items-start gap-3">
                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${statusTone(o.status)}`}><Package size={18} /></span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold">{shortId(o.id)}</span>
                                <span className={`badge ${statusTone(o.status)}`}>{STATUS_LABELS[o.status]}</span>
                                <span className="badge bg-page text-muted">{o.payMethod}</span>
                                {o.paid && <span className="badge bg-success-soft text-success">Paid</span>}
                              </div>
                              <p className="mt-1 text-xs text-muted">{o.customerName} · +91 {o.customerPhone} → {o.shopName} ({o.shopArea})</p>
                              <p className="text-xs text-muted">{o.items.map((i) => `${i.brandName} ${i.sizeMl}ml ×${i.qty}`).join(', ')}</p>
                              <p className="mt-1 text-[11px] text-muted">Placed {formatDateTime(o.createdAt)}{o.rider ? ` · Rider: ${o.rider.name} (+91 ${o.rider.phone})` : ''}{o.cancelReason ? ` · ${o.cancelReason}` : ''}{o.rejectReason ? ` · ${o.rejectReason}` : ''}</p>
                            </div>
                            <div className="ml-auto flex shrink-0 items-center gap-3">
                              <span className="font-display text-xl font-extrabold">{money(o.total)}</span>
                              {CANCELABLE.includes(o.status) && (
                                <button disabled={busy !== null} onClick={() => cancelOrder(o.id)} className="btn-danger !min-h-9 px-3 text-xs">
                                  {busy === `order-${o.id}` ? <Spinner className="h-4 w-4" /> : <X size={14} />} Cancel
                                </button>
                              )}
                              {o.status === 'DELIVERED' && (
                                <>
                                  <span className={`badge ${o.settled ? 'bg-success-soft text-success' : 'bg-warn-soft text-warn'}`}>{o.settled ? 'Settled' : 'Not settled'}</span>
                                  {o.settled ? (
                                    <button disabled={busy !== null} onClick={() => settleOrder(o.id, false)} className="btn-secondary !min-h-9 px-3 text-xs">
                                      {busy === `settle-${o.id}` ? <Spinner className="h-4 w-4" /> : <Undo2 size={14} />} Undo settled
                                    </button>
                                  ) : (
                                    <button disabled={busy !== null} onClick={() => settleOrder(o.id, true)} className="btn-secondary !min-h-9 px-3 text-xs">
                                      {busy === `settle-${o.id}` ? <Spinner className="h-4 w-4" /> : <BadgeCheck size={14} />} Mark settled
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Reports */}
              {tab === 'reports' && (
                <div>
                  <SectionHeading title="Problem reports" subtitle={`${data.reports.length} reports from customers`} />
                  {data.reports.length === 0 ? (
                    <EmptyState icon={FileWarning} title="No reports" text="Customer problem reports appear here." />
                  ) : (
                    <div className="space-y-2.5">
                      {data.reports.map((r) => (
                        <Card key={r.id}>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="badge bg-warn-soft text-warn">{r.category}</span>
                            <span className={`badge ${r.status === 'OPEN' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success'}`}>{r.status}</span>
                            <span className="text-xs text-muted">{r.customerName} · Order {shortId(r.orderId)} · {formatDateTime(r.createdAt)}</span>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-ink/80">{r.note}</p>
                          <button
                            type="button"
                            disabled={busy === `report-${r.id}`}
                            onClick={() => resolveReport(r.id, r.status !== 'OPEN')}
                            className="btn-secondary mt-3 !min-h-9 px-3 text-xs"
                          >
                            {busy === `report-${r.id}` ? <Spinner className="h-3.5 w-3.5" /> : r.status === 'OPEN' ? <BadgeCheck size={13} /> : <Undo2 size={13} />}
                            {r.status === 'OPEN' ? 'Mark resolved' : 'Reopen report'}
                          </button>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Rules */}
              {tab === 'rules' && rulesForm && (
                <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
                  <Card>
                    <SectionHeading title="State rules" subtitle={`Applies to ${data.rules.stateName}`} />
                    <div className="mt-3 space-y-3">
                      <div className="flex items-center justify-between gap-3 rounded-2xl bg-page/70 px-3.5 py-3">
                        <div>
                          <p className="text-sm font-extrabold">Delivery</p>
                          <p className="text-xs text-muted">Turn off to stop all new orders.</p>
                        </div>
                        <ToggleSwitch
                          label="Delivery enabled"
                          checked={rulesForm.deliveryEnabled}
                          onChange={(next) => setRulesForm({ ...rulesForm, deliveryEnabled: next })}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="label" htmlFor="rule-age">Minimum age</label>
                          <input id="rule-age" className="input" type="number" min={21} max={30} value={rulesForm.minAge} onChange={(e) => setRulesForm({ ...rulesForm, minAge: e.target.value })} />
                        </div>
                        <div>
                          <label className="label" htmlFor="rule-spirit">Spirit / wine limit</label>
                          <input id="rule-spirit" className="input" type="number" min={1} max={12} value={rulesForm.maxSpirit} onChange={(e) => setRulesForm({ ...rulesForm, maxSpirit: e.target.value })} />
                        </div>
                        <div>
                          <label className="label" htmlFor="rule-beer">Beer limit</label>
                          <input id="rule-beer" className="input" type="number" min={1} max={24} value={rulesForm.maxBeer} onChange={(e) => setRulesForm({ ...rulesForm, maxBeer: e.target.value })} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="label" htmlFor="rule-open">Sale open time</label>
                          <input id="rule-open" className="input" type="time" value={rulesForm.openTime} onChange={(e) => setRulesForm({ ...rulesForm, openTime: e.target.value })} />
                        </div>
                        <div>
                          <label className="label" htmlFor="rule-close">Sale close time</label>
                          <input id="rule-close" className="input" type="time" value={rulesForm.closeTime} onChange={(e) => setRulesForm({ ...rulesForm, closeTime: e.target.value })} />
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted">Order limits are bottles per order. Customers can order only inside the sale hours.</p>
                      <button type="button" onClick={() => void saveRules()} disabled={busy !== null} className="btn-primary w-full !min-h-11 text-sm">
                        {busy === 'rules' ? <Spinner className="h-4 w-4" /> : <ShieldCheck size={16} />} Save rules
                      </button>
                    </div>
                  </Card>

                  <Card>
                    <SectionHeading title="Dry days" subtitle="Orders are blocked on these dates" />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <input type="date" className="input min-w-0 flex-1" value={dryDay} onChange={(e) => setDryDay(e.target.value)} aria-label="Dry day date" />
                      <button type="button" onClick={() => void addDryDay()} disabled={busy !== null || !dryDay} className="btn-primary !min-h-11 shrink-0 px-4 text-sm">
                        {busy === 'dry-add' ? <Spinner className="h-4 w-4" /> : <Plus size={16} />} Add
                      </button>
                    </div>
                    {data.rules.dryDays.length === 0 ? (
                      <p className="mt-3 rounded-2xl bg-page/70 px-3.5 py-3 text-xs text-muted">No dry days added.</p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {data.rules.dryDays.map((day) => (
                          <div key={day} className="flex items-center gap-3 rounded-2xl border border-line px-3.5 py-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warn-soft text-warn"><CalendarOff size={16} /></span>
                            <span className="flex-1 text-sm font-bold">{formatDay(day)}</span>
                            <button disabled={busy !== null} onClick={() => removeDryDay(day)} className="icon-btn !h-9 !w-9 hover:bg-danger-soft hover:text-danger" aria-label={`Remove dry day ${day}`}>
                              {busy === `dry-${day}` ? <Spinner className="h-4 w-4" /> : <X size={16} />}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-4 flex items-start gap-2 rounded-2xl bg-page/70 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
                      <Wallet size={14} className="mt-0.5 shrink-0 text-brand" />
                      Shop settlement is 90% of item total. Rider keeps the delivery fee. Platform keeps the commission and fee.
                    </div>
                  </Card>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
