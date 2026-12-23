import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import type { Address, HomeData, StateRules } from '../../shared/types';
import { api } from '../lib/api';
import { useCart } from '../lib/cart';
import { CartPanel } from './CartPanel';
import { Spinner } from './ui';

export function CartSheet() {
  const { sheetOpen, closeSheet, count, addresses, setAddresses } = useCart();
  const navigate = useNavigate();
  const [rules, setRules] = useState<StateRules | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sheetOpen) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    api<HomeData>('/api/home').then((data) => {
      if (cancelled) return;
      setRules(data.rules);
      setAddresses(data.addresses);
      setLoading(false);
    }).catch((e: any) => {
      if (cancelled) return;
      setError(e?.message ?? 'Could not load checkout.');
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [sheetOpen, setAddresses]);

  useEffect(() => {
    if (!sheetOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [sheetOpen, closeSheet]);

  if (!sheetOpen) return null;

  const handleAddresses = (list: Address[]) => {
    setAddresses(list);
    window.dispatchEvent(new Event('br-addresses-changed'));
  };

  return (
    <div className="fade-enter fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 backdrop-blur-[3px] lg:items-center lg:p-6" onClick={closeSheet} role="dialog" aria-modal="true" aria-label="Your cart">
      <div
        className="sheet-enter flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[30px] bg-white shadow-2xl lg:rounded-[30px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-brand">Almost there</p>
            <h2 className="font-display text-xl font-extrabold">Your cart · {count} {count === 1 ? 'bottle' : 'bottles'}</h2>
          </div>
          <button onClick={closeSheet} className="icon-btn !h-10 !w-10" aria-label="Close cart">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-sm font-semibold text-muted">
              <Spinner className="h-6 w-6 text-brand" /> Loading checkout…
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-danger-soft p-4 text-sm font-semibold text-danger">{error}</div>
          ) : (
            <CartPanel
              addresses={addresses}
              rules={rules}
              onAddressesChange={handleAddresses}
              onClose={closeSheet}
              onPlaced={(orderId) => {
                closeSheet();
                navigate(`/track/${orderId}`);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
