import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck, Banknote, Check, ClipboardList, Clock, Eye, EyeOff, Minus, Package, Pencil, Phone,
  Plus, RefreshCw, Search, ShieldAlert, ShoppingBag, TriangleAlert, Wallet, X,
} from 'lucide-react';
import type { Category, Order, OrderStatus, Product, ShopOverview } from '../../shared/types';
import { CATEGORIES, STATUS_LABELS, categoryInfo, money } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { useNow, usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { browserNotify, playChime } from '../lib/sound';
import { useToast } from '../lib/toast';
import { countdown, formatDateTime, formatTime, initials, shortId, statusTone } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { BottleArt } from '../components/BottleArt';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorState, LiveDot, PageSkeleton, SectionHeading, Spinner, StatCard, ToggleSwitch } from '../components/ui';

const REJECT_REASONS = ['Out of stock', 'Shop closing soon', 'Cannot deliver to this area', 'Other'];

/* ----------------------------- Orders tab ----------------------------- */

function OrderItems({ order }: { order: Order }) {
  return (
    <div className="space-y-1.5">
      {order.items.map((it) => (
        <div key={it.productId} className="flex items-start justify-between gap-2 text-sm">
          <span className="min-w-0">
            <span className="font-bold">{it.qty} × {it.brandName}</span>
            <span className="text-muted"> · {it.sizeMl} ml</span>
          </span>
          <span className="shrink-0 text-xs font-bold text-muted">{money(it.unitPrice * it.qty)}</span>
        </div>
      ))}
    </div>
  );
}

function NewOrderCard({
  order, serverOffset, busy, onAccept, onReject,
}: {
  order: Order; serverOffset: number; busy: boolean; onAccept: () => void; onReject: () => void;
}) {
  const now = useNow(1000);
  const left = Math.max(0, (order.respondBy ?? 0) - (now + serverOffset));
  const urgent = left < 60_000;
  return (
    <div className={`card overflow-hidden border-2 ${urgent ? 'border-danger/40' : 'border-accent/50'}`}>
      <div className={`flex items-center justify-between gap-2 px-4 py-2.5 ${urgent ? 'bg-danger-soft' : 'bg-accent-soft'}`}>
        <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide ${urgent ? 'text-danger' : 'text-accent'}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current animate-soft-pulse" /> New order
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${urgent ? 'bg-danger text-white' : 'bg-white text-accent'}`}>
          Respond in {countdown(left)}
        </span>
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-lg font-extrabold">{shortId(order.id)}</p>
          <span className="text-xs text-muted">{formatTime(order.createdAt)}</span>
        </div>
        <div className="mt-2.5"><OrderItems order={order} /></div>
        <div className="mt-3 space-y-1.5 rounded-2xl bg-page/70 px-3.5 py-3 text-xs text-muted">
          <p className="flex items-start gap-2"><span className="mt-0.5 font-bold text-ink">Drop:</span> <span>{order.dropText}{order.dropLandmark ? `, ${order.dropLandmark}` : ''}</span></p>
          <p className="flex items-center justify-between gap-2">
            <span><strong className="text-ink">{order.payMethod === 'CASH' ? 'Cash at door' : 'UPI at door'}</strong> · {order.customerName ?? 'Customer'}</span>
            <span className="font-display text-lg font-extrabold text-ink">{money(order.total)}</span>
          </p>
        </div>
        <div className="mt-3.5 grid grid-cols-[1fr_auto] gap-2.5">
          <button onClick={onAccept} disabled={busy || left <= 0} className="btn-primary !min-h-[48px] text-sm">
            {busy ? <Spinner className="h-4 w-4" /> : <Check size={18} />} Accept order
          </button>
          <button onClick={onReject} disabled={busy || left <= 0} className="btn-secondary !min-h-[48px] border-danger/20 px-4 text-sm text-danger hover:bg-danger-soft">
            <X size={17} /> Reject
          </button>
        </div>
      </div>
    </div>
  );
}

function ShopOrderCard({
  order, busyKey, onPack, onReturn,
}: {
  order: Order; busyKey: string; onPack: () => void; onReturn: () => void;
}) {
  const isAccepted = order.status === 'ACCEPTED';
  const isRiderStage = ['RIDER_ASSIGNED', 'PICKED_UP', 'ARRIVED'].includes(order.status);
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-base font-extrabold">{shortId(order.id)}</p>
          <p className="text-[11px] text-muted">{formatTime(order.createdAt)} · {order.customerName ?? 'Customer'}</p>
        </div>
        <span className={`badge ${statusTone(order.status as OrderStatus)}`}>{STATUS_LABELS[order.status]}</span>
      </div>
      <div className="mt-3"><OrderItems order={order} /></div>
      <div className="mt-3 rounded-2xl bg-page/70 px-3.5 py-3 text-xs leading-relaxed text-muted">
        <p><strong className="text-ink">Drop:</strong> {order.dropText}{order.dropLandmark ? `, ${order.dropLandmark}` : ''}</p>
        <p className="mt-1"><strong className="text-ink">{order.payMethod === 'CASH' ? 'Cash' : 'UPI'} at door</strong> · {money(order.total)} · Your share {money(Math.round(order.itemsTotal * 0.9))}</p>
      </div>
      {order.status === 'DELIVERY_FAILED' && (
        <p className="mt-2.5 rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">Return reason: {order.failReason ?? 'Delivery failed at the door'}</p>
      )}
      {isAccepted && (
        <button onClick={onPack} disabled={busyKey === `${order.id}:pack`} className="btn-primary mt-3.5 w-full !min-h-[48px] text-sm">
          {busyKey === `${order.id}:pack` ? <Spinner className="h-4 w-4" /> : <Package size={17} />} Mark packed & ready
        </button>
      )}
      {isRiderStage && order.rider && (
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-info-soft px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-info"><BadgeCheck size={18} /></span>
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-extrabold text-ink">{order.rider.name} · {order.rider.vehicleNo}</p>
            <p className="text-muted">{order.status === 'RIDER_ASSIGNED' ? 'Heading to your shop' : order.status === 'PICKED_UP' ? 'Picked up — on the way' : 'At the customer door'}</p>
          </div>
          <a href={`tel:${order.rider.phone}`} className="btn-secondary !min-h-10 shrink-0 px-3 text-xs"><Phone size={14} /> Call</a>
        </div>
      )}
      {order.status === 'DELIVERY_FAILED' && (
        <button onClick={onReturn} disabled={busyKey === `${order.id}:return`} className="btn-primary mt-3.5 w-full !min-h-[48px] text-sm">
          {busyKey === `${order.id}:return` ? <Spinner className="h-4 w-4" /> : <Check size={17} />} Accept return & restore stock
        </button>
      )}
      {order.status === 'PACKED' && (
        <p className="mt-3 rounded-xl bg-brand-soft px-3 py-2.5 text-xs font-semibold leading-relaxed text-brand">
          Packed. Waiting for a nearby rider to claim this order.
        </p>
      )}
      {order.status === 'ACCEPTED' && (
        <p className="mt-2 text-[11px] leading-relaxed text-muted">Stock is already reserved for this order. Pack the bottles and mark it ready.</p>
      )}
      {order.status === 'DELIVERED' && (
        <p className="mt-2.5 text-[11px] font-semibold text-success">Delivered at {formatTime(order.deliveredAt)} · {order.paid ? 'Paid' : 'Unpaid'}</p>
      )}
    </div>
  );
}

function ShopOrdersTab({
  data, busyKey, onAccept, onReject, onPack, onReturn,
}: {
  data: ShopOverview; busyKey: string;
  onAccept: (id: string) => void; onReject: (id: string) => void; onPack: (id: string) => void; onReturn: (id: string) => void;
}) {
  const orders = data.orders;
  const serverOffset = data.serverNow - Date.now();
  const placed = orders.filter((o) => o.status === 'PLACED');
  const accepted = orders.filter((o) => o.status === 'ACCEPTED');
  const ready = orders.filter((o) => o.status === 'PACKED');
  const riderStage = orders.filter((o) => ['RIDER_ASSIGNED', 'PICKED_UP', 'ARRIVED'].includes(o.status));
  const failed = orders.filter((o) => o.status === 'DELIVERY_FAILED');
  const recent = orders.filter((o) => ['DELIVERED', 'REJECTED', 'CANCELLED', 'RETURNED'].includes(o.status)).slice(0, 12);

  const activeCount = placed.length + accepted.length + ready.length + riderStage.length + failed.length;

  return (
    <div>
      {activeCount === 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 text-sm text-muted">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><ClipboardList size={19} /></span>
          <span className="leading-snug"><strong className="text-ink">No active orders.</strong> Keep this screen open. A chime plays when a new order arrives.</span>
        </div>
      )}
      <div className="lg:columns-2 lg:gap-5">
        <section className="mb-5 break-inside-avoid">
          <SectionHeading title="New orders" subtitle="Respond within 3 minutes, or the order auto-rejects" action={<span className="badge bg-accent-soft text-accent">{placed.length} waiting</span>} />
          {placed.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white/60 px-4 py-5 text-center text-sm text-muted">No new orders right now.</div>
          ) : (
            <div className="space-y-3">
              {placed.map((o) => (
                <NewOrderCard
                  key={o.id} order={o} serverOffset={serverOffset} busy={busyKey.startsWith(`${o.id}:`)}
                  onAccept={() => onAccept(o.id)} onReject={() => onReject(o.id)}
                />
              ))}
            </div>
          )}
        </section>

        {accepted.length > 0 && (
          <section className="mb-5 break-inside-avoid">
            <SectionHeading title="Preparing" subtitle="Accepted orders waiting to be packed" action={<span className="badge bg-brand-soft text-brand">{accepted.length}</span>} />
            <div className="space-y-3">
              {accepted.map((o) => (
                <ShopOrderCard key={o.id} order={o} busyKey={busyKey} onPack={() => onPack(o.id)} onReturn={() => onReturn(o.id)} />
              ))}
            </div>
          </section>
        )}

        {ready.length > 0 && (
          <section className="mb-5 break-inside-avoid">
            <SectionHeading title="Ready for rider" subtitle="Online riders can see and claim these orders" action={<span className="badge bg-info-soft text-info">{ready.length}</span>} />
            <div className="space-y-3">
              {ready.map((o) => (
                <ShopOrderCard key={o.id} order={o} busyKey={busyKey} onPack={() => onPack(o.id)} onReturn={() => onReturn(o.id)} />
              ))}
            </div>
          </section>
        )}

        {riderStage.length > 0 && (
          <section className="mb-5 break-inside-avoid">
            <SectionHeading title="On the way" subtitle="Rider picked up or arriving at the door" action={<span className="badge bg-info-soft text-info">{riderStage.length}</span>} />
            <div className="space-y-3">
              {riderStage.map((o) => (
                <ShopOrderCard key={o.id} order={o} busyKey={busyKey} onPack={() => onPack(o.id)} onReturn={() => onReturn(o.id)} />
              ))}
            </div>
          </section>
        )}

        {failed.length > 0 && (
          <section className="mb-5 break-inside-avoid">
            <SectionHeading title="Return pending" subtitle="Delivery failed. Take the bottles back to restore stock." action={<span className="badge bg-danger-soft text-danger">{failed.length}</span>} />
            <div className="space-y-3">
              {failed.map((o) => (
                <ShopOrderCard key={o.id} order={o} busyKey={busyKey} onPack={() => onPack(o.id)} onReturn={() => onReturn(o.id)} />
              ))}
            </div>
          </section>
        )}

        <section className="mb-5 break-inside-avoid">
          <SectionHeading title="Recent orders" subtitle="Delivered, rejected, cancelled or returned" />
          {recent.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white/60 px-4 py-5 text-center text-sm text-muted">Past orders appear here.</div>
          ) : (
            <div className="card divide-y divide-line overflow-hidden">
              {recent.map((o) => (
                <div key={o.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-page text-xs font-extrabold text-muted">{initials(o.customerName ?? 'C')}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{shortId(o.id)} · {money(o.total)}</p>
                    <p className="truncate text-[11px] text-muted">{formatDateTime(o.createdAt)} · {o.items.length} item{o.items.length === 1 ? '' : 's'}</p>
                  </div>
                  <span className={`badge shrink-0 ${statusTone(o.status as OrderStatus)}`}>{STATUS_LABELS[o.status]}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* ---------------------------- Inventory tab --------------------------- */

function ProductFormModal({
  mode, product, brands, onClose, onSaved,
}: {
  mode: 'add' | 'edit'; product?: Product; brands: ShopOverview['brands']; onClose: () => void; onSaved: () => void;
}) {
  const { show } = useToast();
  const [brandId, setBrandId] = useState(product?.brandId ?? brands[0]?.id ?? '');
  const [sizeMl, setSizeMl] = useState(product?.sizeMl ?? 750);
  const [mrp, setMrp] = useState(product ? String(product.mrp) : '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [stock, setStock] = useState(product ? String(product.stock) : '12');
  const [busy, setBusy] = useState(false);
  const [requestBrand, setRequestBrand] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandCategory, setNewBrandCategory] = useState<Category>('whisky');
  const [addedBrands, setAddedBrands] = useState<ShopOverview['brands']>([]);

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === 'add') {
        if (!brandId) { show('Choose a brand first.', 'warning'); return; }
        await api('/api/shop/products', {
          method: 'POST',
          body: { brandId, sizeMl: Number(sizeMl), mrp: Number(mrp), price: Number(price), stock: Number(stock) },
        });
        show('Bottle added to your shop. Customers can see it now.', 'success');
      } else if (product) {
        await api(`/api/shop/products/${product.id}`, {
          method: 'PATCH',
          body: { mrp: Number(mrp), price: Number(price), stock: Number(stock) },
        });
        show('Bottle updated.', 'success');
      }
      onSaved();
    } catch (e: any) {
      show(e?.message ?? 'Could not save the bottle.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitBrand = async () => {
    if (newBrandName.trim().length < 2) { show('Enter the brand name.', 'warning'); return; }
    setBusy(true);
    try {
      const res = await api<{ brand: { id: string; name: string; category: Category; approved: boolean }; pending: boolean }>('/api/shop/brands', {
        method: 'POST',
        body: { name: newBrandName.trim(), category: newBrandCategory },
      });
      setNewBrandName('');
      setRequestBrand(false);
      if (res.pending) {
        show('Brand sent for admin approval. You can add bottles after approval.', 'info');
        return;
      }
      setAddedBrands((prev) => (prev.some((b) => b.id === res.brand.id) ? prev : [...prev, res.brand]));
      setBrandId(res.brand.id);
      show('Brand added. You can add it now.', 'success');
    } catch (e: any) {
      show(e?.message ?? 'Could not add the brand.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const brandOptions = [...brands, ...addedBrands.filter((b) => !brands.some((x) => x.id === b.id))];

  return (
    <Modal
      open
      onClose={onClose}
      title={requestBrand ? 'Add a new brand' : mode === 'add' ? 'Add a bottle' : 'Edit bottle'}
      subtitle={requestBrand ? 'Add a new brand. Admin must approve it before you can add bottles.' : mode === 'add' ? 'Add size, MRP, selling price and stock.' : `${product?.brandName} · ${product?.sizeMl} ml`}
    >
      {requestBrand ? (
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="new-brand-name">Brand name</label>
            <input id="new-brand-name" className="input" value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="e.g. Amrut Fusion" maxLength={60} />
          </div>
          <div>
            <label className="label" htmlFor="new-brand-category">Category</label>
            <select id="new-brand-category" className="input" value={newBrandCategory} onChange={(e) => setNewBrandCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <div className="flex gap-2.5">
            <button onClick={() => setRequestBrand(false)} className="btn-secondary flex-1 text-sm">Back</button>
            <button onClick={submitBrand} disabled={busy} className="btn-primary flex-1 text-sm">{busy ? <Spinner className="h-4 w-4" /> : null} Save brand</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {mode === 'add' ? (
            <div>
              <label className="label" htmlFor="product-brand">Brand</label>
              <select id="product-brand" className="input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                <option value="">Choose a brand</option>
                {brandOptions.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} · {CATEGORIES.find((c) => c.id === b.category)?.label}</option>
                ))}
              </select>
              <button type="button" onClick={() => setRequestBrand(true)} className="mt-2 inline-flex min-h-8 items-center gap-1 text-xs font-bold text-brand hover:underline">
                <Plus size={14} /> Brand not listed? Add a new brand
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl bg-page/70 p-3">
              <BottleArt category={product!.category} label={product!.brandName} className="h-16 w-11" />
              <div>
                <p className="font-bold">{product!.brandName}</p>
                <p className="text-xs text-muted">{categoryInfo(product!.category).label} · {product!.sizeMl} ml</p>
              </div>
            </div>
          )}
          {mode === 'add' && (
            <div>
              <label className="label" htmlFor="product-size">Bottle size</label>
              <select id="product-size" className="input" value={sizeMl} onChange={(e) => setSizeMl(Number(e.target.value))}>
                {[180, 375, 650, 750, 1000].map((s) => <option key={s} value={s}>{s} ml</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="product-mrp">MRP (₹)</label>
              <input id="product-mrp" className="input" type="number" inputMode="numeric" min={1} value={mrp} onChange={(e) => setMrp(e.target.value)} placeholder="950" />
            </div>
            <div>
              <label className="label" htmlFor="product-price">Selling price (₹)</label>
              <input id="product-price" className="input" type="number" inputMode="numeric" min={1} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="890" />
            </div>
          </div>
          <p className="-mt-2 text-[11px] leading-relaxed text-muted">Selling price cannot be more than MRP. The server checks this again.</p>
          <div>
            <label className="label" htmlFor="product-stock">{mode === 'add' ? 'Opening stock (bottles)' : 'Stock in hand (bottles)'}</label>
            <input id="product-stock" className="input" type="number" inputMode="numeric" min={0} max={500} value={stock} onChange={(e) => setStock(e.target.value)} />
          </div>
          <div className="flex gap-2.5 pt-1">
            <button onClick={onClose} className="btn-secondary flex-1 text-sm">Cancel</button>
            <button onClick={submit} disabled={busy} className="btn-primary flex-1 text-sm">{busy ? <Spinner className="h-4 w-4" /> : <Check size={17} />} {mode === 'add' ? 'Add bottle' : 'Save changes'}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ShopInventoryTab({
  data, onRefresh, busyId, onUpdate,
}: {
  data: ShopOverview; onRefresh: () => void; busyId: string; onUpdate: (id: string, body: Record<string, unknown>) => void;
}) {
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<{ mode: 'add' | 'edit'; product?: Product } | null>(null);
  const products = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.products.filter((p) => !q || `${p.brandName} ${p.category} ${p.sizeMl}`.toLowerCase().includes(q));
  }, [data.products, query]);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input !pl-11" placeholder="Search your bottles…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search inventory" />
        </div>
        <button onClick={() => setModal({ mode: 'add' })} className="btn-primary shrink-0 text-sm">
          <Plus size={17} /> Add bottle
        </button>
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={Package}
          title={data.products.length === 0 ? 'No bottles in your shop yet' : 'No bottles match your search'}
          text={data.products.length === 0 ? 'Add your first brand, size, price and stock. Customers see it immediately.' : 'Try a different brand or clear the search.'}
          action={<button onClick={() => (data.products.length === 0 ? setModal({ mode: 'add' }) : setQuery(''))} className="btn-primary !min-h-11 text-sm">{data.products.length === 0 ? 'Add bottle' : 'Clear search'}</button>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
          {products.map((p) => {
            const info = categoryInfo(p.category);
            const busy = busyId === p.id;
            const stockTone = p.stock <= 0 ? 'bg-danger-soft text-danger' : p.stock <= 3 ? 'bg-warn-soft text-warn' : 'bg-success-soft text-success';
            return (
              <div key={p.id} className={`card flex gap-3 p-3 lg:p-3.5 ${p.isActive ? '' : 'opacity-70'}`}>
                <div className="flex h-[92px] w-[68px] shrink-0 items-center justify-center rounded-2xl" style={{ background: `linear-gradient(150deg, ${info.from}3d, ${info.to}1f)` }}>
                  <BottleArt category={p.category} label={p.brandName} className="h-[80px] w-auto" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[17px] font-bold leading-tight">{p.brandName}</h3>
                      <p className="mt-0.5 text-[11px] font-semibold" style={{ color: info.color }}>{info.label} · {p.sizeMl} ml</p>
                    </div>
                    <span className={`badge shrink-0 ${p.isActive ? 'bg-success-soft text-success' : 'bg-page text-muted'}`}>{p.isActive ? 'Live' : 'Hidden'}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                    <span className="font-display text-lg font-extrabold">{money(p.price)}</span>
                    {p.mrp > p.price && <span className="text-[11px] text-muted line-through">MRP {money(p.mrp)}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <div className="flex min-h-10 items-center gap-1 rounded-xl border border-line bg-white p-1">
                      <button onClick={() => onUpdate(p.id, { stock: Math.max(0, p.stock - 1) })} disabled={busy || p.stock <= 0} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-page disabled:opacity-40" aria-label={`Reduce stock of ${p.brandName}`}><Minus size={14} /></button>
                      <span className={`min-w-9 rounded-lg px-1.5 py-1 text-center text-xs font-extrabold ${stockTone}`}>{p.stock}</span>
                      <button onClick={() => onUpdate(p.id, { stock: Math.min(500, p.stock + 1) })} disabled={busy || p.stock >= 500} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-page disabled:opacity-40" aria-label={`Increase stock of ${p.brandName}`}><Plus size={14} /></button>
                    </div>
                    <button onClick={() => setModal({ mode: 'edit', product: p })} className="btn-secondary !min-h-10 px-3 text-xs"><Pencil size={14} /> Edit</button>
                    <button
                      onClick={() => onUpdate(p.id, { isActive: !p.isActive })}
                      disabled={busy}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold text-muted hover:bg-page"
                    >
                      {busy ? <Spinner className="h-3.5 w-3.5" /> : p.isActive ? <EyeOff size={15} /> : <Eye size={15} />} {p.isActive ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <ProductFormModal
          mode={modal.mode}
          product={modal.product}
          brands={data.brands}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); onRefresh(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------- Earnings tab ---------------------------- */

function ShopEarningsTab({ data }: { data: ShopOverview }) {
  const delivered = data.orders.filter((o) => o.status === 'DELIVERED');
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <StatCard label="Today's sales" value={money(data.stats.todaySales)} hint={`${data.stats.todayOrders} orders today`} icon={ShoppingBag} tone="brand" />
        <StatCard label="Your share today" value={money(data.stats.todayShare)} hint="After 10% commission" icon={Wallet} tone="green" />
        <StatCard label="Pending settlement" value={money(data.stats.pendingSettlement)} hint="Delivered, not settled" icon={Clock} tone="amber" />
        <StatCard label="Delivered orders" value={String(delivered.length)} hint="In recent history" icon={BadgeCheck} tone="blue" />
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-white px-4 py-3.5 text-xs leading-relaxed text-muted">
        <strong className="text-ink">How your money is split:</strong> shop share = 90% of item total. Platform keeps 10% commission + ₹10 fee. Rider keeps the ₹40 delivery fee. Cash is collected by the rider; UPI is collected at the door through the platform QR. Settlement is recorded in the order ledger.
      </div>

      {delivered.length === 0 ? (
        <EmptyState icon={Wallet} title="No delivered orders yet" text="Completed deliveries and your settlement share appear here." />
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden grid-cols-[1.2fr_0.7fr_0.7fr_0.8fr_0.7fr_0.7fr] gap-3 border-b border-line bg-page/60 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted lg:grid">
            <span>Order</span><span>Items total</span><span>Commission</span><span>Your share</span><span>Payment</span><span>Settlement</span>
          </div>
          <div className="divide-y divide-line">
            {delivered.map((o) => {
              const share = Math.round(o.itemsTotal * 0.9);
              const commission = o.itemsTotal - share;
              return (
                <div key={o.id} className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3.5 text-sm lg:grid-cols-[1.2fr_0.7fr_0.7fr_0.8fr_0.7fr_0.7fr] lg:items-center">
                  <div className="col-span-2 lg:col-span-1">
                    <p className="font-extrabold">{shortId(o.id)}</p>
                    <p className="text-[11px] text-muted">{formatDateTime(o.deliveredAt ?? o.createdAt)}</p>
                  </div>
                  <div><span className="mr-1 text-[10px] font-bold uppercase text-muted lg:hidden">Items</span><span className="font-semibold">{money(o.itemsTotal)}</span></div>
                  <div><span className="mr-1 text-[10px] font-bold uppercase text-muted lg:hidden">Commission</span><span className="font-semibold text-danger">−{money(commission)}</span></div>
                  <div><span className="mr-1 text-[10px] font-bold uppercase text-muted lg:hidden">Share</span><span className="font-extrabold text-success">{money(share)}</span></div>
                  <div><span className="badge bg-page text-muted">{o.payMethod === 'CASH' ? 'Cash' : 'UPI'}</span></div>
                  <div><span className={`badge ${o.settled ? 'bg-success-soft text-success' : 'bg-warn-soft text-warn'}`}>{o.settled ? 'Paid' : 'Pending'}</span></div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- Page -------------------------------- */

export function ShopPanel() {
  const { user, refresh: refreshUser } = useAuth();
  const [params] = useSearchParams();
  const tab = params.get('tab') ?? 'orders';
  const { show } = useToast();
  const { data, error, loading, refresh, setData } = usePoll<ShopOverview>(
    `shop:${user?.id ?? 'none'}`,
    () => api<ShopOverview>('/api/shop/overview'),
    2500,
  );
  const [busyKey, setBusyKey] = useState('');
  const [toggling, setToggling] = useState(false);
  const [rejectOrder, setRejectOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);
  const [rejectNote, setRejectNote] = useState('');
  const knownPlaced = useRef<Set<string> | null>(null);

  useEffect(() => {
    document.title = 'Rapid Mandhu — Drinks at your door';
    return () => { document.title = 'Rapid Mandhu — Drinks at your door'; };
  }, []);

  useEffect(() => {
    if (!data || data.pending) return;
    const placed = data.orders.filter((o) => o.status === 'PLACED');
    const ids = new Set(placed.map((o) => o.id));
    if (knownPlaced.current) {
      const fresh = placed.filter((o) => !knownPlaced.current!.has(o.id));
      if (fresh.length > 0) {
        playChime('new-order');
        browserNotify('New order received!', `${shortId(fresh[0].id)} · ${money(fresh[0].total)} · respond in 3 minutes`);
        show(`New order ${shortId(fresh[0].id)} received. Accept or reject in 3 minutes.`, 'info');
      }
    }
    knownPlaced.current = ids;
    document.title = placed.length > 0 ? `(${placed.length}) New order · Rapid Mandhu` : 'Rapid Mandhu — Drinks at your door';
  }, [data, show]);

  const act = async (id: string, action: string, extra?: Record<string, unknown>) => {
    setBusyKey(`${id}:${action}`);
    try {
      await api(`/api/shop/orders/${id}/${action}`, { method: 'POST', body: extra ?? {} });
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not update the order.', 'error');
      await refresh();
    } finally {
      setBusyKey('');
    }
  };

  const acceptOrder = async (id: string) => {
    setBusyKey(`${id}:accept`);
    try {
      await api(`/api/shop/orders/${id}/accept`, { method: 'POST', body: {} });
      show('Order accepted. Stock is reserved.', 'success');
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not accept the order.', 'error');
      await refresh();
    } finally {
      setBusyKey('');
    }
  };

  const confirmReject = async () => {
    if (!rejectOrder) return;
    const order = rejectOrder;
    const reason = rejectNote.trim() ? `${rejectReason}: ${rejectNote.trim()}` : rejectReason;
    setRejectOrder(null);
    setRejectNote('');
    setBusyKey(`${order.id}:reject`);
    try {
      await api(`/api/shop/orders/${order.id}/reject`, { method: 'POST', body: { reason } });
      show('Order rejected. Stock is released.', 'info');
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not reject the order.', 'error');
      await refresh();
    } finally {
      setBusyKey('');
    }
  };

  const toggleOpen = async (next: boolean) => {
    if (!data?.shop) return;
    setToggling(true);
    setData((prev) => prev ? { ...prev, shop: prev.shop ? { ...prev.shop, isOpen: next } : prev.shop } : prev);
    try {
      await api('/api/shop/settings', { method: 'PATCH', body: { isOpen: next } });
      show(next ? 'Shop is open. Orders can come in.' : 'Shop is closed. Customers cannot place new orders.', next ? 'success' : 'info');
    } catch (e: any) {
      show(e?.message ?? 'Could not change the shop status.', 'error');
    } finally {
      setToggling(false);
      await refresh();
    }
  };

  const updateProduct = async (id: string, body: Record<string, unknown>) => {
    setBusyKey(id);
    try {
      await api(`/api/shop/products/${id}`, { method: 'PATCH', body });
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not update the bottle.', 'error');
      await refresh();
    } finally {
      setBusyKey('');
    }
  };

  const refreshAll = async () => {
    await refreshUser();
    await refresh();
  };

  const pageTitle = data?.shop?.name ?? 'Shop partner';
  const pageSubtitle = data?.shop ? `${data.shop.area} · ${tab === 'inventory' ? 'Inventory' : tab === 'earnings' ? 'Earnings' : 'Live orders'}` : 'Partner panel';

  if (loading && !data) {
    return <AppShell pageTitle="Shop partner" pageSubtitle="Loading your shop…"><PageSkeleton cards={4} /></AppShell>;
  }
  if (error && !data) {
    return <AppShell pageTitle="Shop partner"><ErrorState message={error.message} onRetry={() => void refresh()} /></AppShell>;
  }
  if (!data) return null;

  if (data.pending || !data.shop) {
    const blocked = data.pendingStatus === 'BLOCKED';
    return (
      <AppShell pageTitle="Shop partner" pageSubtitle="Application status">
        <div className="mx-auto max-w-xl">
          <div className="card p-6 text-center lg:p-8">
            <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${blocked ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>
              {blocked ? <ShieldAlert size={32} /> : <Clock size={32} />}
            </span>
            <span className={`badge mt-4 ${blocked ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>{blocked ? 'BLOCKED' : 'PENDING APPROVAL'}</span>
            <h2 className="mt-2 font-display text-[28px] font-extrabold leading-tight">{blocked ? 'Your shop is blocked' : 'Your shop is not active yet'}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              {blocked
                ? 'This shop is blocked. Contact support to review your licence details. You cannot accept orders while blocked.'
                : 'This shop is not active right now. Contact support or refresh to check your shop status.'}
            </p>
            {data.shop && (
              <div className="mx-auto mt-5 max-w-md space-y-2 rounded-2xl bg-page/70 p-4 text-left text-sm">
                <div className="flex justify-between gap-3"><span className="text-muted">Shop</span><span className="text-right font-bold">{data.shop.name}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">Owner</span><span className="text-right font-bold">{user?.name}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">Licence no.</span><span className="text-right font-bold">{data.shop.licenceNo}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">Area</span><span className="text-right font-bold">{data.shop.area}</span></div>
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button onClick={() => void refreshAll()} className="btn-primary px-5 text-sm"><RefreshCw size={16} /> Refresh status</button>
              <Link to="/profile" className="btn-secondary px-5 text-sm">View profile</Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const shop = data.shop;
  return (
    <AppShell pageTitle={pageTitle} pageSubtitle={pageSubtitle} bottomSpace="nav">
      <div className="mx-auto max-w-6xl">
        {/* Shop header + toggle */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-white p-3.5 shadow-[var(--shadow-soft)] lg:mb-5 lg:p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-extrabold text-white" style={{ background: 'linear-gradient(135deg, #5B2A86, #8B4FD1)' }}>
              {initials(shop.name)}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand">Shop partner</p>
              <h2 className="truncate font-display text-xl font-extrabold leading-tight">{shop.name}</h2>
              <p className="truncate text-xs text-muted">{shop.area} · Licence {shop.licenceNo}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-page/70 px-3.5 py-2.5">
            <span className={`badge ${shop.isOpen ? 'bg-success-soft text-success' : 'bg-white text-muted'}`}>
              {shop.isOpen ? '● Shop open' : 'Shop closed'}
            </span>
            <ToggleSwitch checked={shop.isOpen} onChange={toggleOpen} disabled={toggling} label="Shop open for orders" />
            <span className="hidden text-xs font-bold sm:block">{shop.isOpen ? 'Accepting orders' : 'Not accepting'}</span>
          </div>
        </div>

        {!shop.isOpen && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-warn/20 bg-warn-soft px-4 py-3 text-sm font-semibold leading-relaxed text-warn">
            <TriangleAlert size={17} className="mt-0.5 shrink-0" /> Your shop is closed. Customers can browse, but they cannot place new orders until you turn the shop open.
          </div>
        )}

        {tab !== 'earnings' && (
          <div className="mb-4 grid grid-cols-2 gap-2.5 lg:mb-5 lg:grid-cols-4 lg:gap-3">
            <StatCard label="New orders" value={String(data.stats.pendingCount)} hint="Respond within 3 min" icon={Clock} tone={data.stats.pendingCount > 0 ? 'accent' : 'brand'} />
            <StatCard label="Preparing" value={String(data.stats.preparingCount)} hint="Accepted, not packed" icon={Package} tone="brand" />
            <StatCard label="Today's orders" value={String(data.stats.todayOrders)} hint="Non-cancelled" icon={ClipboardList} tone="blue" />
            <StatCard label="Today's sales" value={money(data.stats.todaySales)} hint={`Your share ${money(data.stats.todayShare)}`} icon={Banknote} tone="green" />
          </div>
        )}

        {tab === 'inventory' && (
          <>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold lg:text-2xl">Bottle menu</h2>
                <p className="mt-0.5 text-sm text-muted">{data.products.length} bottles · {data.stats.lowStock} low stock</p>
              </div>
              {data.stats.lowStock > 0 && <span className="badge bg-warn-soft text-warn">{data.stats.lowStock} low stock</span>}
            </div>
            <ShopInventoryTab data={data} onRefresh={() => void refresh()} busyId={busyKey} onUpdate={updateProduct} />
          </>
        )}

        {tab === 'earnings' && <ShopEarningsTab data={data} />}

        {(tab === 'orders' || !['orders', 'inventory', 'earnings'].includes(tab)) && (
          <>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold lg:text-2xl">Order queue</h2>
                <p className="mt-0.5 text-sm text-muted">Updates live. Accept, pack, and hand over to the rider.</p>
              </div>
              <LiveDot />
            </div>
            <ShopOrdersTab
              data={data}
              busyKey={busyKey}
              onAccept={acceptOrder}
              onReject={(id) => { setRejectReason(REJECT_REASONS[0]); setRejectNote(''); setRejectOrder(data.orders.find((o) => o.id === id) ?? null); }}
              onPack={(id) => void act(id, 'pack')}
              onReturn={(id) => void act(id, 'return')}
            />
          </>
        )}
      </div>

      <Modal open={!!rejectOrder} onClose={() => setRejectOrder(null)} title="Reject this order?" subtitle={rejectOrder ? `${shortId(rejectOrder.id)} · ${money(rejectOrder.total)}` : ''}>
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">Stock is released back to your shop immediately. The customer sees your reason.</p>
          <div>
            <span className="label">Reason</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {REJECT_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setRejectReason(r)} className={`min-h-11 rounded-2xl border px-3 text-left text-sm font-bold transition ${rejectReason === r ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white hover:bg-page'}`}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="reject-note">Note for customer (optional)</label>
            <input id="reject-note" className="input" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="e.g. Only 1 bottle left, not 2" maxLength={100} />
          </div>
          <div className="flex gap-2.5">
            <button onClick={() => setRejectOrder(null)} className="btn-secondary flex-1 text-sm">Keep order</button>
            <button onClick={confirmReject} className="btn-danger flex-1 text-sm"><X size={17} /> Reject order</button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
