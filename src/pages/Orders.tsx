import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, PackageCheck, ReceiptText } from 'lucide-react';
import type { Order } from '../../shared/types';
import { ACTIVE_STATUSES, STATUS_LABELS, money } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { formatDateTime, initials, shortId, statusTone } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { EmptyState, ErrorState, LiveDot, PageSkeleton, Spinner } from '../components/ui';

type Filter = 'all' | 'active' | 'done';

function OrderCard({ order }: { order: Order }) {
  const active = ACTIVE_STATUSES.includes(order.status);
  const summary = order.items.map((i) => `${i.brandName} ${i.sizeMl}ml × ${i.qty}`);
  return (
    <Link
      to={`/track/${order.id}`}
      className="card group block p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)]"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft font-display text-base font-extrabold text-brand">
          {initials(order.shopName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-display text-[17px] font-bold leading-tight">{order.shopName}</h3>
              <p className="mt-0.5 text-xs text-muted">{formatDateTime(order.createdAt)} · {shortId(order.id)}</p>
            </div>
            <span className={`badge shrink-0 ${statusTone(order.status)}`}>{STATUS_LABELS[order.status]}</span>
          </div>
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink/70">
            {summary.slice(0, 2).join(' · ')}{summary.length > 2 ? ` · +${summary.length - 2} more` : ''}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-line pt-3">
            <div>
              <span className="text-[11px] font-semibold text-muted">Total · {order.payMethod === 'CASH' ? 'Cash' : 'UPI'} at door</span>
              <p className="font-display text-lg font-extrabold leading-tight">{money(order.total)}</p>
            </div>
            <span className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold ${active ? 'bg-brand text-white' : 'bg-page text-brand'}`}>
              {active ? 'Track live' : 'View details'} <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function OrdersPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const { data, error, loading, refresh } = usePoll<{ orders: Order[] }>(
    `orders:${user?.id ?? 'none'}`,
    () => api<{ orders: Order[] }>('/api/orders/mine'),
    5000,
  );

  const orders = data?.orders ?? [];
  const filtered = useMemo(() => {
    if (filter === 'active') return orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
    if (filter === 'done') return orders.filter((o) => !ACTIVE_STATUSES.includes(o.status));
    return orders;
  }, [orders, filter]);

  const activeCount = orders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;

  return (
    <AppShell pageTitle="Your orders" pageSubtitle="Live orders, past bills and problem reports" bottomSpace="nav">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold">Orders</h2>
            <div className="mt-1 flex items-center gap-2">
              <LiveDot label="Status updates live" />
              {activeCount > 0 && <span className="badge bg-accent-soft text-accent">{activeCount} active</span>}
            </div>
          </div>
          <div className="grid w-full grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm sm:w-auto">
            {([
              { id: 'all', label: `All ${orders.length}` },
              { id: 'active', label: `Active ${activeCount}` },
              { id: 'done', label: `Past ${orders.length - activeCount}` },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`min-h-10 rounded-xl px-3 text-xs font-bold transition ${filter === f.id ? 'bg-brand text-white' : 'text-muted hover:bg-page'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading && !data ? (
          <PageSkeleton cards={3} />
        ) : error && !data ? (
          <ErrorState message={error.message} onRetry={() => void refresh()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={filter === 'active' ? PackageCheck : ReceiptText}
            title={filter === 'all' ? 'No orders yet' : filter === 'active' ? 'No live orders' : 'No past orders'}
            text={filter === 'all' ? 'Pick a nearby wine shop, add a bottle and place your first demo order.' : 'Switch the filter to see your other orders.'}
            action={<Link to="/" className="btn-primary">Browse shops</Link>}
          />
        ) : (
          <div className="stagger grid gap-3 lg:grid-cols-2 lg:gap-4">
            {filtered.map((o) => <OrderCard key={o.id} order={o} />)}
          </div>
        )}
        {loading && data && (
          <p className="mt-4 flex items-center justify-center gap-2 text-xs font-semibold text-muted"><Spinner className="h-3.5 w-3.5" /> Refreshing…</p>
        )}
      </div>
    </AppShell>
  );
}
