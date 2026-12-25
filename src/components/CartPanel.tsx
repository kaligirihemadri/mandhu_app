import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote, ChevronRight, LocateFixed, LockKeyhole, MapPin, Plus, ShoppingBag, Smartphone, Store, Trash2, TriangleAlert,
} from 'lucide-react';
import type { Address, StateRules } from '../../shared/types';
import { DEMO_ONLY_NOTICE, money, ORDERS_DISABLED_MESSAGE } from '../../shared/types';
import { DEFAULT_CENTER } from '../../shared/geo';
import { api } from '../lib/api';
import { useCart } from '../lib/cart';
import { useAuthConfig } from '../lib/config';
import { useToast } from '../lib/toast';
import { servicePauseReason } from '../lib/format';
import { BottleArt } from './BottleArt';
import { Modal } from './Modal';
import { ResumeButton } from './ResumeModal';
import { Spinner } from './ui';

interface CartPanelProps {
  addresses: Address[];
  rules: StateRules | null;
  onAddressesChange?: (list: Address[]) => void;
  onClose?: () => void;
  wide?: boolean;
  className?: string;
}

export function CartPanel({ addresses, rules, onAddressesChange, onClose, wide = false, className = '' }: CartPanelProps) {
  const { items, shopName, subtotal, setQty, removeItem } = useCart();
  const { show } = useToast();
  const { config } = useAuthConfig();
  const upiEnabled = Boolean(config.upiId);
  const [payMethod, setPayMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [addressId, setAddressId] = useState('');
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [label, setLabel] = useState('Home');
  const [line, setLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState({ ...DEFAULT_CENTER });
  const [locating, setLocating] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  useEffect(() => {
    if (!addresses.some((a) => a.id === addressId)) {
      const preferred = addresses.find((a) => a.isDefault) ?? addresses[0];
      setAddressId(preferred?.id ?? '');
    }
  }, [addresses, addressId]);

  useEffect(() => {
    if (!upiEnabled && payMethod === 'UPI') setPayMethod('CASH');
  }, [upiEnabled, payMethod]);

  const paused = servicePauseReason(rules);
  const spiritCount = useMemo(() => items.filter((i) => i.category !== 'beer').reduce((s, i) => s + i.qty, 0), [items]);
  const beerCount = useMemo(() => items.filter((i) => i.category === 'beer').reduce((s, i) => s + i.qty, 0), [items]);
  const limitIssue = rules
    ? spiritCount > rules.maxSpirit
      ? `Limit is ${rules.maxSpirit} spirit / wine bottles per order. Remove ${spiritCount - rules.maxSpirit}.`
      : beerCount > rules.maxBeer
        ? `Limit is ${rules.maxBeer} beer bottles per order. Remove ${beerCount - rules.maxBeer}.`
        : null
    : null;
  const deliveryFee = 40;
  const platformFee = 10;
  const total = subtotal + deliveryFee + platformFee;

  const saveAddress = async () => {
    if (line.trim().length < 6) {
      show('Enter your house number and street.', 'warning');
      return;
    }
    setSavingAddress(true);
    try {
      const res = await api<{ addresses: Address[] }>('/api/addresses', {
        method: 'POST',
        body: { label: label.trim() || 'Home', line: line.trim(), landmark: landmark.trim(), lat: coords.lat, lng: coords.lng },
      });
      onAddressesChange?.(res.addresses);
      const created = res.addresses.find((a) => a.line === line.trim());
      if (created) setAddressId(created.id);
      setShowAddressForm(false);
      setLine('');
      setLandmark('');
      setLabel('Home');
      show('Address saved.', 'success');
    } catch (e: any) {
      show(e?.message ?? 'Could not save the address.', 'error');
    } finally {
      setSavingAddress(false);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      show('Location is not supported on this device. Using the default area.', 'warning');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setLocating(false);
        show('Location pinned to this device.', 'success');
      },
      () => {
        setLocating(false);
        show('Could not get location. Using a default location near Hitech City.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
    );
  };

  // Order placement is disabled in this concept app. The button shows the notice only.
  const showOrderNotice = () => setNoticeOpen(true);

  if (!items.length) {
    return (
      <div className={`flex flex-col items-center rounded-3xl border border-dashed border-line bg-page/50 px-5 py-9 text-center ${className}`}>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand shadow-[var(--shadow-soft)]">
          <ShoppingBag size={26} />
        </span>
        <h3 className="mt-4 font-display text-lg font-bold">Your cart is empty</h3>
        <p className="mt-1 max-w-xs text-sm text-muted">Pick a nearby shop and add a bottle to get started.</p>
        <Link to="/" onClick={onClose} className="btn-primary mt-4 !min-h-11 px-5 text-sm">
          Browse shops
        </Link>
      </div>
    );
  }

  const itemsBlock = (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.productId} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-2.5">
          <div className="flex h-16 w-12 shrink-0 items-center justify-center rounded-xl bg-page">
            <BottleArt category={item.category} label={item.brandName} className="h-14 w-10" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{item.brandName}</p>
            <p className="text-xs text-muted">{item.sizeMl} ml · {money(item.price)} each</p>
            <p className="mt-0.5 text-sm font-extrabold">{money(item.price * item.qty)}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1 rounded-xl bg-brand p-1 text-white">
              <button
                onClick={() => setQty(item.productId, item.qty - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 active:scale-95"
                aria-label={`Decrease ${item.brandName}`}
              >
                −
              </button>
              <span className="w-5 text-center text-sm font-extrabold">{item.qty}</span>
              <button
                onClick={() => setQty(item.productId, item.qty + 1)}
                disabled={item.qty >= item.stock}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 active:scale-95 disabled:opacity-40"
                aria-label={`Increase ${item.brandName}`}
              >
                <Plus size={14} strokeWidth={3} />
              </button>
            </div>
            <button onClick={() => removeItem(item.productId)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-danger" aria-label={`Remove ${item.brandName}`}>
              <Trash2 size={12} /> Remove
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  const addressBlock = (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-extrabold">Delivery address</h3>
        <button type="button" onClick={() => setShowAddressForm((v) => !v)} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand hover:bg-brand-soft">
          <Plus size={14} /> {showAddressForm ? 'Close' : 'Add new'}
        </button>
      </div>
      {showAddressForm && (
        <div className="mb-3 space-y-3 rounded-2xl border border-line bg-page/60 p-3.5">
          <div className="grid grid-cols-3 gap-2">
            {['Home', 'Work', 'Other'].map((x) => (
              <button key={x} type="button" onClick={() => setLabel(x)} className={`min-h-10 rounded-xl border text-xs font-bold ${label === x ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>
                {x}
              </button>
            ))}
          </div>
          <div>
            <label className="label" htmlFor="cart-address-line">House / street</label>
            <input id="cart-address-line" className="input" value={line} onChange={(e) => setLine(e.target.value)} placeholder="Flat 402, Lakeview Residency, Hitech City Road" maxLength={180} />
          </div>
          <div>
            <label className="label" htmlFor="cart-address-landmark">Landmark (optional)</label>
            <input id="cart-address-landmark" className="input" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Near Metro Pillar A-12" maxLength={120} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={useMyLocation} disabled={locating} className="btn-secondary !min-h-10 px-3 text-xs">
              {locating ? <Spinner className="h-4 w-4" /> : <LocateFixed size={15} />} Use my location
            </button>
            <button type="button" onClick={saveAddress} disabled={savingAddress} className="btn-primary !min-h-10 flex-1 px-3 text-xs">
              {savingAddress ? <Spinner className="h-4 w-4" /> : null} Save address
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-muted">The rider uses the map pin from this address. Use the device location for an exact pin.</p>
        </div>
      )}
      {addresses.length === 0 && !showAddressForm ? (
        <button type="button" onClick={() => setShowAddressForm(true)} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-brand/40 bg-brand-soft/60 px-4 py-3.5 text-left text-sm font-bold text-brand">
          <MapPin size={18} /> Add a delivery address
        </button>
      ) : (
        <div className="space-y-2">
          {addresses.map((a) => {
            const selected = a.id === addressId;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setAddressId(a.id)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${selected ? 'border-brand bg-brand-soft/60' : 'border-line bg-white hover:bg-page'}`}
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${selected ? 'border-brand' : 'border-line'}`}>
                  {selected && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-bold"><MapPin size={13} className="text-brand" /> {a.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">{a.line}{a.landmark ? `, ${a.landmark}` : ''}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const paymentBlock = (
    <div>
      <h3 className="mb-2 text-sm font-extrabold">Pay at the door</h3>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setPayMethod('CASH')}
          className={`flex min-h-[74px] items-center gap-2.5 rounded-2xl border p-3 text-left transition ${payMethod === 'CASH' ? 'border-brand bg-brand-soft/70' : 'border-line bg-white hover:bg-page'}`}
        >
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${payMethod === 'CASH' ? 'bg-brand text-white' : 'bg-page text-ink'}`}>
            <Banknote size={20} />
          </span>
          <span>
            <span className="block text-sm font-extrabold">Cash</span>
            <span className="block text-[11px] leading-tight text-muted">Pay the rider</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => { if (upiEnabled) setPayMethod('UPI'); }}
          disabled={!upiEnabled}
          className={`flex min-h-[74px] items-center gap-2.5 rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${payMethod === 'UPI' ? 'border-brand bg-brand-soft/70' : 'border-line bg-white hover:bg-page'}`}
        >
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${payMethod === 'UPI' ? 'bg-brand text-white' : 'bg-page text-ink'}`}>
            <Smartphone size={20} />
          </span>
          <span>
            <span className="block text-sm font-extrabold">UPI</span>
            <span className="block text-[11px] leading-tight text-muted">{upiEnabled ? 'Scan QR at door' : 'Not available now'}</span>
          </span>
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        {!upiEnabled
          ? 'UPI payment is not set up yet. Pay cash at the door.'
          : payMethod === 'CASH'
            ? 'Keep exact change ready. The rider collects the full amount at your door.'
            : 'A UPI QR appears at the door. Pay only after the customer shows a successful payment screen.'}
      </p>
    </div>
  );

  const billBlock = (
    <div className="rounded-2xl bg-page/70 p-4">
      <div className="space-y-2 text-sm">
        <div className="flex justify-between"><span className="text-muted">Item total</span><span className="font-semibold">{money(subtotal)}</span></div>
        <div className="flex justify-between"><span className="text-muted">Delivery fee</span><span className="font-semibold">{money(deliveryFee)}</span></div>
        <div className="flex justify-between"><span className="text-muted">Platform fee</span><span className="font-semibold">{money(platformFee)}</span></div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-dashed border-line pt-3">
        <span className="font-display text-base font-bold">To pay at door</span>
        <span className="font-display text-2xl font-extrabold">{money(total)}</span>
      </div>
    </div>
  );

  const actionBlock = (
    <div>
      {paused && (
        <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-warn/20 bg-warn-soft px-3.5 py-3 text-xs font-semibold leading-relaxed text-warn">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {paused}
        </div>
      )}
      {limitIssue && (
        <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-danger/20 bg-danger-soft px-3.5 py-3 text-xs font-semibold leading-relaxed text-danger">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {limitIssue}
        </div>
      )}
      <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-danger/20 bg-danger-soft px-3.5 py-3 text-xs font-semibold leading-relaxed text-danger">
        <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {DEMO_ONLY_NOTICE}
      </div>
      <button type="button" onClick={showOrderNotice} aria-haspopup="dialog" className="btn-secondary w-full !min-h-[54px] text-base">
        <LockKeyhole size={18} /> Orders are disabled
      </button>
      <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
        This app is only a concept project (demo). It does not sell or deliver alcohol.
      </p>
    </div>
  );

  return (
    <div className={`${wide ? 'lg:grid lg:grid-cols-[1.02fr_0.98fr] lg:items-start lg:gap-6' : ''} ${className}`}>
      <div className="space-y-5">
        <div className="flex items-center gap-2.5 rounded-2xl bg-brand-soft/70 px-3.5 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand"><Store size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide text-brand/70">Ordering from</p>
            <p className="truncate text-sm font-extrabold text-brand-dark">{shopName}</p>
          </div>
          {onClose && <button onClick={onClose} className="text-xs font-bold text-brand underline underline-offset-2">Keep shopping</button>}
        </div>
        {itemsBlock}
        {addressBlock}
      </div>
      <div className="mt-5 space-y-5 lg:mt-0">
        {paymentBlock}
        {billBlock}
        {actionBlock}
        {wide && (
          <div className="flex items-center justify-between rounded-2xl border border-line px-4 py-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><LockKeyhole size={13} /> Secure checkout</span>
            <Link to="/" className="inline-flex items-center font-bold text-brand">Add more bottles <ChevronRight size={14} /></Link>
          </div>
        )}
      </div>
      <Modal open={noticeOpen} onClose={() => setNoticeOpen(false)} title="Orders are disabled" subtitle="Concept project (demo)">
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3.5 text-sm font-semibold leading-relaxed text-danger">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" />
            <span>{ORDERS_DISABLED_MESSAGE}</span>
          </div>
          <p className="text-sm leading-relaxed text-muted">
            I blocked order placement because selling alcohol without a valid licence is illegal. I built this project to show my skills — open to job and internship opportunities.
          </p>
          <div className="flex flex-wrap gap-2">
            <ResumeButton />
            <button type="button" onClick={() => setNoticeOpen(false)} className="btn-secondary !min-h-11 px-4 text-sm">Close</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
