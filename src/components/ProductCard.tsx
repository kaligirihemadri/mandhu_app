import { useState } from 'react';
import { Minus, Plus, TriangleAlert } from 'lucide-react';
import { categoryInfo, type Product } from '../../shared/types';
import { useCart } from '../lib/cart';
import { BottleArt } from './BottleArt';
import { Modal } from './Modal';
import { ResumeButton } from './ResumeModal';

export function ProductCard({ product, disabled = false }: { product: Product; disabled?: boolean }) {
  const { items, setQty } = useCart();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const qty = items.find((i) => i.productId === product.id)?.qty ?? 0;
  const info = categoryInfo(product.category);
  const out = product.stock <= 0;
  const low = !out && product.stock <= 3;
  const discount = product.mrp > product.price ? Math.round((1 - product.price / product.mrp) * 100) : 0;

  return (
    <div className="group flex flex-col rounded-3xl border border-line bg-white p-2.5 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)] sm:p-3">
      <div
        className="relative flex h-32 items-center justify-center overflow-hidden rounded-2xl sm:h-40 lg:h-44"
        style={{ background: `linear-gradient(150deg, ${info.from}3d 0%, ${info.to}1f 100%)` }}
      >
        <span className="absolute left-2 top-2 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-extrabold text-ink/75 backdrop-blur">
          {product.sizeMl} ml
        </span>
        {low && (
          <span className="absolute right-2 top-2 rounded-full bg-warn-soft px-2 py-0.5 text-[10px] font-extrabold text-warn">
            Only {product.stock} left
          </span>
        )}
        <BottleArt category={product.category} label={product.brandName} className="h-28 w-auto drop-shadow-[0_12px_12px_rgba(35,15,60,0.18)] transition duration-300 group-hover:-rotate-2 group-hover:scale-105 sm:h-32 lg:h-36" />
        {out && (
          <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-1.5 text-center text-[11px] font-bold text-white backdrop-blur-sm">
            Sold out
          </span>
        )}
      </div>
      <div className="mt-2.5 flex flex-1 flex-col px-0.5 pb-0.5">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.1em]" style={{ color: info.color }}>
          {info.label}
        </p>
        <h3 className="mt-0.5 line-clamp-2 font-display text-[15px] font-bold leading-tight sm:text-[17px]">
          {product.brandName}
        </h3>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span className="text-[17px] font-extrabold sm:text-lg">₹{product.price}</span>
          {discount > 0 && <span className="text-[11px] text-muted line-through">₹{product.mrp}</span>}
          {discount > 0 && <span className="text-[10px] font-extrabold text-success">{discount}% off</span>}
        </div>
        <div className="mt-2.5 flex-1" />
        {out || disabled ? (
          <button type="button" disabled className="btn-secondary w-full !min-h-11 px-2 text-xs sm:text-sm">
            {out ? 'Sold out' : 'Shop closed'}
          </button>
        ) : qty > 0 ? (
          <div className="flex min-h-11 items-center justify-between rounded-2xl bg-brand px-1.5 py-1 text-white">
            <button
              type="button"
              onClick={() => setQty(product.id, qty - 1)}
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/15 active:scale-95"
              aria-label={`Decrease ${product.brandName}`}
            >
              <Minus size={15} strokeWidth={3} />
            </button>
            <span className="text-sm font-extrabold">{qty}</span>
            <button
              type="button"
              onClick={() => setQty(product.id, qty + 1)}
              disabled={qty >= product.stock}
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/15 active:scale-95 disabled:opacity-40"
              aria-label={`Increase ${product.brandName}`}
            >
              <Plus size={15} strokeWidth={3} />
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setNoticeOpen(true)} aria-haspopup="dialog" className="btn-secondary w-full !min-h-11 px-2 text-xs sm:text-sm">
            <TriangleAlert size={14} /> Not available
          </button>
        )}
      </div>
      <Modal open={noticeOpen} onClose={() => setNoticeOpen(false)} title="Alcohol cannot be added" subtitle="Concept project (demo)">
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3.5 text-sm font-semibold leading-relaxed text-danger">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" />
            <span>You cannot add alcohol on this app. This app is only a concept project (demo). It does not sell or deliver alcohol. Alcohol is harmful to health. Selling alcohol without a valid licence is illegal.</span>
          </div>
          <p className="text-sm leading-relaxed text-muted">I blocked ordering because selling alcohol without a valid licence is illegal. I built this project to show my skills — open to job and internship opportunities.</p>
          <div className="flex flex-wrap gap-2">
            <ResumeButton />
            <button type="button" onClick={() => setNoticeOpen(false)} className="btn-secondary !min-h-11 px-4 text-sm">Close</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
