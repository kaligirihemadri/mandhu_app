import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { HomeData } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { AppShell } from '../components/AppShell';
import { CartPanel } from '../components/CartPanel';
import { ErrorState, PageSkeleton } from '../components/ui';

export function CartPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading, refresh, setData } = usePoll<HomeData>(
    `home:${user?.id ?? 'none'}`,
    () => api<HomeData>('/api/home'),
    10000,
  );

  useEffect(() => {
    const onAddresses = () => { void refresh(); };
    window.addEventListener('br-addresses-changed', onAddresses);
    return () => window.removeEventListener('br-addresses-changed', onAddresses);
  }, [refresh]);

  return (
    <AppShell pageTitle="Your cart" pageSubtitle="Review bottles, address and payment" bottomSpace="nav">
      <div className="mx-auto max-w-6xl">
        {loading && !data ? (
          <PageSkeleton cards={2} />
        ) : error && !data ? (
          <ErrorState message={error.message} onRetry={() => void refresh()} />
        ) : data ? (
          <>
            <div className="mb-4 hidden items-center justify-between lg:flex">
              <div>
                <h2 className="font-display text-2xl font-extrabold">Checkout</h2>
                <p className="mt-0.5 text-sm text-muted">One shop per order. Pay cash or UPI when the rider arrives.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-xs font-bold text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" /> Prices confirmed by server
              </span>
            </div>
            <div className="card p-4 sm:p-5 lg:p-6">
              <CartPanel
                wide
                addresses={data.addresses}
                rules={data.rules}
                onAddressesChange={(list) => setData((prev) => (prev ? { ...prev, addresses: list } : prev))}
                onPlaced={(orderId) => navigate(`/track/${orderId}`)}
              />
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
