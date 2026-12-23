import { ChevronRight, ShoppingBag } from 'lucide-react';
import { useCart } from '../lib/cart';
import { money } from '../../shared/types';

export function CartBar() {
  const { count, subtotal, shopName, openSheet } = useCart();
  if (!count) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom))] z-40 px-4 lg:hidden">
      <button
        type="button"
        onClick={openSheet}
        className="pointer-events-auto mx-auto flex min-h-[62px] w-full max-w-lg items-center gap-3 rounded-[22px] bg-brand px-4 py-2.5 text-left text-white shadow-[var(--shadow-float)] transition active:scale-[0.99]"
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <ShoppingBag size={21} />
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-brand bg-accent px-1 text-[10px] font-extrabold leading-none">
            {count}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[11px] font-semibold text-white/65">{shopName}</span>
          <span className="block text-[15px] font-extrabold">{money(subtotal)} <span className="text-xs font-medium text-white/65">+ fees</span></span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-sm font-extrabold text-brand">
          View cart <ChevronRight size={16} />
        </span>
      </button>
    </div>
  );
}
