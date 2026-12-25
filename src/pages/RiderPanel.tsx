import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, BadgeCheck, Banknote, Bike, Check, CheckCircle2, Clock,
  LockKeyhole, MapPin, Navigation, Phone, Play, RefreshCw, ShieldAlert,
  Square, Store, TriangleAlert, Wallet, X,
} from 'lucide-react';
import type { Order, RiderOverview } from '../../shared/types';
import { money } from '../../shared/types';
import { formatKm, interpolate } from '../../shared/geo';
import { useAuth } from '../lib/auth';
import { useAuthConfig } from '../lib/config';
import { usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { browserNotify, playChime } from '../lib/sound';
import { useToast } from '../lib/toast';
import { formatDateTime, formatTime, initials, shortId } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { MapView } from '../components/MapView';
import { Modal } from '../components/Modal';
import { QrCode, upiLink } from '../components/QrCode';
import { EmptyState, ErrorState, LiveDot, PageSkeleton, SectionHeading, Spinner, StatCard, ToggleSwitch } from '../components/ui';

const FAIL_REASONS = ['Customer under 21 / no valid ID', 'Customer is heavily intoxicated', 'Customer not available at address', 'Customer refused to pay', 'Address not found / unsafe'];

function mapsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function DoorstepPanel({
  order, busy, onComplete,
}: {
  order: Order; busy: boolean;
  onComplete: (payload: { ageOk: boolean; paid: boolean; code: string }) => Promise<{ ok: boolean; error?: any }>;
}) {
  const [ageOk, setAgeOk] = useState(false);
  const [paid, setPaid] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState(order.attemptsLeft ?? 5);
  const [qrOpen, setQrOpen] = useState(false);
  const { config } = useAuthConfig();
  const upiId = config.upiId;
  const locked = Boolean(order.codeLocked) || attemptsLeft <= 0;

  const submit = async () => {
    if (locked || !ageOk || !paid || code.length !== 4 || busy) return;
    setError('');
    const res = await onComplete({ ageOk, paid, code });
    if (!res.ok) {
      const err = res.error;
      setError(err?.message ?? 'Could not complete the delivery. Try again.');
      if (typeof err?.data?.attemptsLeft === 'number') setAttemptsLeft(err.data.attemptsLeft);
      setCode('');
      playChime('warning');
    }
  };

  const StepCheck = ({ done }: { done: boolean }) => (
    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${done ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>
      {done ? <Check size={15} strokeWidth={3} /> : null}
    </span>
  );

  return (
    <div className="space-y-3">
      {/* Step 1 */}
      <button type="button" onClick={() => setAgeOk((v) => !v)} className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${ageOk ? 'border-success/40 bg-success-soft/60' : 'border-line bg-white hover:bg-page'}`}>
        <StepCheck done={ageOk} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold">Step 1 · ID checked, customer is 21+</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted">Check a government photo ID. If under 21 or no valid ID, do not hand over the bottle.</span>
        </span>
        <span className="badge shrink-0 bg-white text-brand">Must</span>
      </button>

      {/* Step 2 */}
      <div className={`rounded-2xl border p-3.5 transition ${paid ? 'border-success/40 bg-success-soft/60' : 'border-line bg-white'}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wide text-muted">Step 2 · Collect payment</p>
            <p className="mt-0.5 font-display text-2xl font-extrabold">{money(order.total)}</p>
            <p className="text-xs font-semibold text-muted">{order.payMethod === 'CASH' ? 'Cash at door' : 'UPI at door'}</p>
          </div>
          {order.payMethod === 'UPI' ? (
            upiId ? (
              <button type="button" onClick={() => setQrOpen(true)} className="btn-secondary !min-h-11 shrink-0 px-3 text-xs">Show UPI QR</button>
            ) : (
              <span className="rounded-xl bg-warn-soft px-3 py-2 text-[11px] font-semibold leading-snug text-warn">UPI is not set up. Collect cash instead.</span>
            )
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-success-soft text-success"><Banknote size={21} /></span>
          )}
        </div>
        <button type="button" onClick={() => setPaid((v) => !v)} className="mt-3 flex w-full items-start gap-3 rounded-xl bg-white/70 p-2.5 text-left">
          <StepCheck done={paid} />
          <span>
            <span className="block text-sm font-extrabold">{order.payMethod === 'CASH' ? `Cash received (${money(order.total)})` : 'UPI payment received in my app'}</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">Confirm only after the money reaches you. Do not accept notes you are not sure about.</span>
          </span>
        </button>
      </div>

      {/* Step 3 */}
      <div className={`rounded-2xl border p-3.5 transition ${locked ? 'border-danger/30 bg-danger-soft/60' : 'border-line bg-white'}`}>
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-muted">Step 3 · Delivery code</p>
        <p className="mt-0.5 text-sm font-extrabold">Ask the customer for their 4-digit code</p>
        {locked ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-white px-3 py-3 text-xs font-semibold leading-relaxed text-danger">
            <LockKeyhole size={16} className="mt-0.5 shrink-0" /> Code locked after 5 wrong attempts. Contact support for help. Do not hand over the bottle until support resolves it.
          </div>
        ) : (
          <>
            <label className="sr-only" htmlFor={`door-code-${order.id}`}>4-digit delivery code</label>
            <input
              id={`door-code-${order.id}`}
              className="input mt-3 !h-16 !rounded-2xl !border-2 !border-brand/20 bg-brand-soft/40 text-center !text-3xl font-extrabold !tracking-[0.55em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="••••"
              maxLength={4}
              disabled={locked}
            />
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              {attemptsLeft < 5 ? `${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left. ` : ''}
              The customer sees this code in their app. Never ask for it before ID and payment are checked.
            </p>
          </>
        )}
      </div>

      {error && (
        <div className="fade-enter flex items-start gap-2 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger" role="alert">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <button type="button" onClick={submit} disabled={busy || locked || !ageOk || !paid || code.length !== 4} className="btn-success w-full !min-h-[54px] text-base">
        {busy ? <Spinner /> : <CheckCircle2 size={19} />} Verify code & complete delivery
      </button>
      <p className="text-center text-[11px] leading-relaxed text-muted">Bottle handover happens only after all three steps are complete.</p>

      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Collect UPI payment" subtitle={`Order ${shortId(order.id)} · ${money(order.total)}`}>
        <div className="flex flex-col items-center text-center">
          {upiId ? (
            <>
              <div className="rounded-3xl border border-line bg-white p-3 shadow-sm"><QrCode value={upiLink(order.total, order.id, upiId)} size={220} /></div>
              <p className="mt-4 font-display text-3xl font-extrabold">{money(order.total)}</p>
              <p className="mt-1 text-sm text-muted">Show this QR to the customer</p>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">Collect the exact amount. After the customer shows a successful payment screen, tap “Payment received”.</p>
            </>
          ) : (
            <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm font-semibold leading-relaxed text-warn">
              UPI payment is not set up yet. Collect cash from the customer instead.
            </p>
          )}
          <button type="button" onClick={() => setQrOpen(false)} className="btn-primary mt-5 w-full">Done</button>
        </div>
      </Modal>
    </div>
  );
}

function ActiveTrip({
  order, rider, livePos, allowPreview, simulate, geoError, busy, onToggleSimulate, onPickup, onArrive, onFail, onComplete,
}: {
  order: Order;
  rider: RiderOverview['rider'];
  livePos: { lat: number; lng: number; ts: number } | null;
  allowPreview: boolean;
  simulate: boolean;
  geoError: string | null;
  busy: string;
  onToggleSimulate: () => void;
  onPickup: () => void;
  onArrive: () => void;
  onFail: () => void;
  onComplete: (payload: { ageOk: boolean; paid: boolean; code: string }) => Promise<{ ok: boolean; error?: any }>;
}) {
  const stage = order.status;
  const riderPoint = livePos
    ? { lat: livePos.lat, lng: livePos.lng }
    : rider && rider.lat != null && rider.lng != null
      ? { lat: rider.lat, lng: rider.lng }
      : { lat: order.shopLat, lng: order.shopLng };
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const title = stage === 'RIDER_ASSIGNED' ? 'Head to the shop' : stage === 'PICKED_UP' ? 'On the way to the customer' : 'At the customer’s door';
  const sub = stage === 'RIDER_ASSIGNED'
    ? `Pick up ${order.items.reduce((s, i) => s + i.qty, 0)} bottle${order.items.reduce((s, i) => s + i.qty, 0) === 1 ? '' : 's'} from ${order.shopName}.`
    : stage === 'PICKED_UP'
      ? `Deliver to ${order.customerName ?? 'the customer'}. ${order.etaMins != null ? `About ${order.etaMins} min away.` : ''}`
      : 'ID check → payment → 4-digit code. All three are required.';

  return (
    <div className="card overflow-hidden border-brand/25">
      <div className="relative overflow-hidden px-4 py-4 text-white lg:px-5" style={{ background: 'linear-gradient(120deg, #3d1b5e 0%, #5b2a86 55%, #8447c8 100%)' }}>
        <span className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide backdrop-blur">Active trip · {shortId(order.id)}</span>
              <span className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide">{stage === 'RIDER_ASSIGNED' ? '1 of 3' : stage === 'PICKED_UP' ? '2 of 3' : '3 of 3'}</span>
            </div>
            <h2 className="mt-2.5 font-display text-[26px] font-extrabold leading-tight lg:text-[30px]">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-white/75">{sub}</p>
          </div>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur"><Bike size={24} /></span>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="rounded-full bg-white/12 px-3 py-1.5">Your fee ₹{order.deliveryFee}</span>
          <span className="rounded-full bg-white/12 px-3 py-1.5">{order.payMethod === 'CASH' ? `Collect ${money(order.total)} cash` : `UPI ${money(order.total)}`}</span>
          <span className="rounded-full bg-white/12 px-3 py-1.5">{formatKm(order.distanceKm ?? 0)} to drop</span>
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_370px]">
        <div className="order-2 space-y-4 p-4 lg:order-1 lg:p-5">
          {stage === 'RIDER_ASSIGNED' && (
            <>
              <div className="rounded-2xl border border-line bg-page/60 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-brand">Pickup from</p>
                <p className="mt-1 font-display text-lg font-extrabold">{order.shopName}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{order.shopArea} · {order.shopPhone ? `Call ${order.shopPhone}` : 'Wine shop'}</p>
                <div className="mt-3 flex gap-2">
                  <a href={mapsUrl(order.shopLat, order.shopLng)} target="_blank" rel="noreferrer" className="btn-secondary !min-h-11 flex-1 px-3 text-xs">
                    <Navigation size={15} /> Open in Maps
                  </a>
                  {order.shopPhone && (
                    <a href={`tel:${order.shopPhone}`} className="btn-secondary !min-h-11 shrink-0 px-3 text-xs"><Phone size={15} /> Call shop</a>
                  )}
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-extrabold">Items checklist</h3>
                  <span className="text-[11px] font-semibold text-muted">{Object.values(checked).filter(Boolean).length}/{order.items.length} checked</span>
                </div>
                <div className="space-y-2">
                  {order.items.map((it) => {
                    const done = Boolean(checked[it.productId]);
                    return (
                      <button key={it.productId} type="button" onClick={() => setChecked((p) => ({ ...p, [it.productId]: !p[it.productId] }))} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${done ? 'border-success/40 bg-success-soft/50' : 'border-line bg-white hover:bg-page'}`}>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${done ? 'border-success bg-success text-white' : 'border-line'}`}>{done ? <Check size={14} strokeWidth={3} /> : null}</span>
                        <span className="min-w-0 flex-1 text-sm font-bold">{it.qty} × {it.brandName} <span className="font-medium text-muted">· {it.sizeMl} ml</span></span>
                        <span className="text-xs font-bold text-muted">{money(it.unitPrice * it.qty)}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">Count the bottles and check the seal before you leave the shop. Then tap Mark picked up.</p>
              </div>
              <button type="button" onClick={onPickup} disabled={busy === `${order.id}:pickup`} className="btn-primary w-full !min-h-[54px] text-base">
                {busy === `${order.id}:pickup` ? <Spinner /> : <CheckCircle2 size={19} />} Mark picked up — start trip
              </button>
            </>
          )}

          {stage === 'PICKED_UP' && (
            <>
              <div className="rounded-2xl border border-line bg-page/60 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-accent">Deliver to</p>
                <p className="mt-1 font-display text-lg font-extrabold">{order.customerName ?? 'Customer'}</p>
                <p className="mt-0.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted"><MapPin size={14} className="mt-0.5 shrink-0 text-brand" /> {order.dropText}{order.dropLandmark ? `, ${order.dropLandmark}` : ''}</p>
                <div className="mt-3 flex gap-2">
                  <a href={mapsUrl(order.dropLat, order.dropLng)} target="_blank" rel="noreferrer" className="btn-secondary !min-h-11 flex-1 px-3 text-xs"><Navigation size={15} /> Open in Maps</a>
                  <a href={`tel:${order.dropPhone}`} className="btn-primary !min-h-11 shrink-0 px-3 text-xs"><Phone size={15} /> Call</a>
                </div>
              </div>
              <div className="rounded-2xl bg-info-soft px-3.5 py-3 text-xs leading-relaxed text-info">
                <strong>At the door:</strong> check ID and age (21+), collect {money(order.total)} by {order.payMethod === 'CASH' ? 'cash' : 'UPI'}, then ask for the 4-digit code from the customer's app.
              </div>
              <button type="button" onClick={onArrive} disabled={busy === `${order.id}:arrive`} className="btn-primary w-full !min-h-[54px] text-base">
                {busy === `${order.id}:arrive` ? <Spinner /> : <MapPin size={19} />} I have arrived at the door
              </button>
            </>
          )}

          {stage === 'ARRIVED' && (
            <>
              <div className="flex items-center gap-2 rounded-2xl bg-page/70 px-3.5 py-2.5 text-xs font-semibold text-muted">
                <MapPin size={15} className="shrink-0 text-brand" />
                <span className="min-w-0 flex-1 truncate">{order.dropText}{order.dropLandmark ? `, ${order.dropLandmark}` : ''}</span>
                <a href={`tel:${order.dropPhone}`} className="shrink-0 font-bold text-brand">Call customer</a>
              </div>
              <DoorstepPanel order={order} busy={busy === `${order.id}:complete`} onComplete={onComplete} />
            </>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-dashed border-line pt-3">
            <p className="text-[11px] leading-relaxed text-muted">Problem at the door? Use the option below. The bottle goes back to the shop.</p>
            <button type="button" onClick={onFail} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-danger hover:bg-danger-soft">
              <X size={14} /> Can't deliver?
            </button>
          </div>
        </div>

        <div className="order-1 border-b border-line p-2 lg:order-2 lg:border-b-0 lg:border-l">
          <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
            <div>
              <p className="text-sm font-extrabold">Live location</p>
              <p className="text-[11px] text-muted">
                {allowPreview && simulate ? 'Map preview moving you to the customer' : livePos ? 'GPS live — keep this screen on' : geoError ? (allowPreview ? 'Waiting for GPS or map preview' : 'Waiting for GPS location') : 'Getting your location…'}
              </p>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${allowPreview && simulate ? 'bg-accent-soft text-accent' : livePos ? 'bg-success-soft text-success' : 'bg-warn-soft text-warn'}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-current animate-soft-pulse" /> {allowPreview && simulate ? 'Preview' : livePos ? 'Live' : 'Waiting'}
            </span>
          </div>
          <MapView
            shop={{ lat: order.shopLat, lng: order.shopLng, name: order.shopName }}
            drop={{ lat: order.dropLat, lng: order.dropLng, label: 'Customer' }}
            rider={{ ...riderPoint, label: 'You' }}
            className="h-56 lg:h-[360px]"
          />
          <div className="space-y-2 px-2 pb-1 pt-2.5">
            {geoError && !(allowPreview && simulate) && (
              <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-warn">
                <TriangleAlert size={14} className="mt-0.5 shrink-0" /> {geoError}
              </p>
            )}
            {allowPreview && stage === 'PICKED_UP' && (
              <button
                type="button"
                onClick={onToggleSimulate}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-extrabold transition ${simulate ? 'border-accent bg-accent text-white' : 'border-line bg-white text-brand hover:bg-page'}`}
              >
                {simulate ? <Square size={14} /> : <Play size={14} />} {simulate ? 'Stop map preview' : 'Map preview'}
              </button>
            )}
            <p className="text-[11px] leading-relaxed text-muted">
              {stage === 'RIDER_ASSIGNED'
                ? 'Your location is shared while you are online. Real GPS starts the moment you mark pickup.'
                : stage === 'PICKED_UP'
                  ? allowPreview
                    ? 'Real GPS shares your position every few seconds. Map preview moves you on the map without walking.'
                    : 'Real GPS shares your position every few seconds while this screen stays open.'
                  : 'The customer sees your last location and “last seen” time. If you lock the screen, the pin can pause.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function RiderEarningsTab({ data }: { data: RiderOverview }) {
  const e = data.earnings;
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <StatCard label="Today's fees" value={money(e.todayFees)} hint={`${e.todayDeliveries} deliveries`} icon={Wallet} tone="green" />
        <StatCard label="This week" value={money(e.weekFees)} hint="Delivery fees only" icon={Bike} tone="brand" />
        <StatCard label="Cash collected" value={money(e.cashCollected)} hint="Cash orders today" icon={Banknote} tone="amber" />
        <StatCard label="UPI collected" value={money(e.upiCollected)} hint="Paid at door by UPI" icon={BadgeCheck} tone="blue" />
      </div>

      <div className="mb-4 grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="card p-4 lg:p-5">
          <h3 className="font-display text-lg font-bold">Cash in hand · settle today</h3>
          <p className="mt-0.5 text-xs text-muted">Cash orders only. UPI payments go to the platform account directly.</p>
          <div className="mt-3 space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-2xl bg-page/70 px-3.5 py-3"><span className="text-muted">Cash collected from customers</span><span className="font-extrabold">{money(e.cashCollected)}</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-warn-soft px-3.5 py-3 text-warn"><span className="font-semibold">Give to shops (their 90% share)</span><span className="font-extrabold">−{money(e.shopDue)}</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-warn-soft px-3.5 py-3 text-warn"><span className="font-semibold">Give to Rapid Mandhu (fee + commission)</span><span className="font-extrabold">−{money(e.platformDue)}</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-success-soft px-3.5 py-3 text-success"><span className="font-bold">You keep (delivery fees)</span><span className="font-display text-xl font-extrabold">{money(e.todayFees)}</span></div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">Settlement is recorded in the order ledger.</p>
        </div>
        <div className="card p-4 lg:p-5">
          <h3 className="font-display text-lg font-bold">How your payout works</h3>
          <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink/75">
            <p className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> You keep the full <strong>₹40 delivery fee</strong> on every delivered order.</p>
            <p className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> For cash orders, you collect the full bill at the door. Give the shop its 90% share and the platform its fee.</p>
            <p className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> For UPI orders, the customer pays the platform QR. Your ₹40 fee is added to your earnings.</p>
            <p className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> One active delivery at a time. Finish it to unlock the next job.</p>
          </div>
        </div>
      </div>

      <SectionHeading title="Completed today" subtitle="Delivered by you · cash and UPI" action={<span className="badge bg-success-soft text-success">{data.completedToday.length} delivered</span>} />
      {data.completedToday.length === 0 ? (
        <EmptyState icon={Wallet} title="No deliveries completed today" text="Go online, claim a packed order and complete the doorstep steps." />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {data.completedToday.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 text-sm">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success"><CheckCircle2 size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{shortId(o.id)} · {o.shopName}</p>
                <p className="text-[11px] text-muted">{formatDateTime(o.deliveredAt ?? o.createdAt)} · {o.items.reduce((s, i) => s + i.qty, 0)} bottles</p>
              </div>
              <div className="text-right">
                <p className="font-display text-base font-extrabold text-success">+{money(o.deliveryFee)}</p>
                <p className="text-[11px] text-muted">{o.payMethod === 'CASH' ? `Cash ${money(o.total)} collected` : `UPI ${money(o.total)}`}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RiderPanel() {
  const { user, refresh: refreshUser } = useAuth();
  const { config } = useAuthConfig();
  const allowPreview = config.demoSeeded;
  const [params] = useSearchParams();
  const tab = params.get('tab') ?? 'jobs';
  const { show } = useToast();
  const { data, error, loading, refresh } = usePoll<RiderOverview>(
    `rider:${user?.id ?? 'none'}`,
    () => api<RiderOverview>('/api/rider/overview'),
    2500,
  );

  const [toggling, setToggling] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [simulate, setSimulate] = useState(false);
  const [livePos, setLivePos] = useState<{ lat: number; lng: number; ts: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [wakeActive, setWakeActive] = useState(false);
  const [failOrder, setFailOrder] = useState<Order | null>(null);
  const [failReason, setFailReason] = useState(FAIL_REASONS[0]);
  const [failNote, setFailNote] = useState('');
  const wakeRef = useRef<any>(null);
  const lastPostRef = useRef(0);
  const simProgressRef = useRef(0);
  const activeOrder = data?.activeOrders?.[0] ?? null;
  const rider = data?.rider ?? null;
  const riderOnline = Boolean(rider?.isOnline);
  const wantWake = Boolean(riderOnline && (activeOrder || (allowPreview && simulate)));
  const wakeSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const acquireWake = useCallback(async () => {
    const nav = navigator as any;
    if (!nav.wakeLock) return false;
    try {
      if (wakeRef.current) return true;
      const sentinel = await nav.wakeLock.request('screen');
      wakeRef.current = sentinel;
      setWakeActive(true);
      sentinel.addEventListener('release', () => {
        if (wakeRef.current === sentinel) {
          wakeRef.current = null;
          setWakeActive(false);
        }
      });
      return true;
    } catch {
      setWakeActive(false);
      return false;
    }
  }, []);

  const releaseWake = useCallback(async () => {
    const sentinel = wakeRef.current;
    wakeRef.current = null;
    if (sentinel) {
      try { await sentinel.release(); } catch { /* ignore */ }
    }
    setWakeActive(false);
  }, []);

  /* Screen wake lock: keep the screen on while online with an active trip. */
  useEffect(() => {
    if (wantWake) {
      void acquireWake();
    } else {
      void releaseWake();
    }
    const onVis = () => {
      if (document.visibilityState === 'visible' && wantWake && !wakeRef.current) void acquireWake();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void releaseWake();
    };
  }, [wantWake, acquireWake, releaseWake]);

  /* Real GPS: watch position while online and not in demo simulation mode. */
  useEffect(() => {
    if (!riderOnline || (allowPreview && simulate)) return;
    if (!('geolocation' in navigator)) {
      setGeoError(
        allowPreview
          ? 'This browser does not support location. Use Map preview to show movement.'
          : 'This browser does not support location. Use a phone with GPS enabled.',
      );
      return;
    }
    setGeoError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          ts: Date.now(),
        };
        setLivePos(next);
        setGeoError(null);
        const now = Date.now();
        if (now - lastPostRef.current >= 3000) {
          lastPostRef.current = now;
          api('/api/rider/location', { method: 'POST', body: { lat: next.lat, lng: next.lng } }).catch(() => {});
        }
      },
      (err) => {
        setGeoError(
          err.code === 1
            ? allowPreview
              ? 'Location permission is off. Allow location for this site, or use Map preview to show movement.'
              : 'Location permission is off. Allow location access for this site and keep GPS on.'
            : allowPreview
              ? 'Could not get your GPS location. Move to an open area, or use Map preview to show movement.'
              : 'Could not get your GPS location. Move to an open area and try again.',
        );
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 12000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [riderOnline, simulate, allowPreview]);

  /* Reset live state when the active order changes. */
  useEffect(() => {
    simProgressRef.current = 0;
    setSimulate(false);
    setLivePos(null);
  }, [activeOrder?.id]);

  /* Demo ride: move from shop to customer over about 54 seconds (demo mode only). */
  useEffect(() => {
    const order = activeOrder;
    if (!allowPreview || !simulate || !order || order.status !== 'PICKED_UP' || !riderOnline) return;
    const steps = 18;
    const tick = () => {
      const nextProgress = Math.min(1, simProgressRef.current + 1 / steps);
      simProgressRef.current = nextProgress;
      const p = interpolate(
        { lat: order.shopLat, lng: order.shopLng },
        { lat: order.dropLat, lng: order.dropLng },
        nextProgress,
      );
      const next = { lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)), ts: Date.now() };
      setLivePos(next);
      lastPostRef.current = Date.now();
      api('/api/rider/location', { method: 'POST', body: { lat: next.lat, lng: next.lng } }).catch(() => {});
      if (nextProgress >= 1) {
        setSimulate(false);
        show('Map preview reached the customer. Tap “I have arrived at the door”.', 'info');
      }
    };
    tick();
    const timer = window.setInterval(tick, 3000);
    return () => window.clearInterval(timer);
    // Only restart when the trip identity, status or coordinates change — not on every poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowPreview, simulate, activeOrder?.id, activeOrder?.status, activeOrder?.shopLat, activeOrder?.shopLng, activeOrder?.dropLat, activeOrder?.dropLng, riderOnline, show]);

  useEffect(() => () => { document.title = 'Rapid Mandhu — Drinks at your door'; }, []);

  const toggleOnline = async (next: boolean) => {
    setToggling(true);
    if (!next && simulate) setSimulate(false);
    try {
      await api('/api/rider/status', { method: 'PATCH', body: { isOnline: next } });
      show(next ? 'You are online. Ready jobs will appear here.' : 'You are offline. You will not get new jobs.', next ? 'success' : 'info');
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not change your status.', 'error');
      await refresh();
    } finally {
      setToggling(false);
    }
  };

  const claim = async (orderId: string) => {
    setBusyAction(`${orderId}:claim`);
    try {
      await api(`/api/rider/orders/${orderId}/claim`, { method: 'POST', body: {} });
      playChime('update');
      show('Order claimed. Head to the shop for pickup.', 'success');
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not claim this order.', 'error');
      await refresh();
    } finally {
      setBusyAction('');
    }
  };

  const simpleAction = async (orderId: string, action: 'pickup' | 'arrive') => {
    setBusyAction(`${orderId}:${action}`);
    try {
      await api(`/api/rider/orders/${orderId}/${action}`, { method: 'POST', body: {} });
      if (action === 'pickup') {
        if (activeOrder) setLivePos({ lat: activeOrder.shopLat, lng: activeOrder.shopLng, ts: Date.now() });
        playChime('update');
        show('Picked up! Live location started. Keep this screen on.', 'success');
      } else {
        playChime('update');
        show('Marked arrived. Check ID and payment first.', 'info');
      }
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not update the trip.', 'error');
      await refresh();
    } finally {
      setBusyAction('');
    }
  };

  const complete = async (orderId: string, payload: { ageOk: boolean; paid: boolean; code: string }): Promise<{ ok: boolean; error?: any }> => {
    setBusyAction(`${orderId}:complete`);
    try {
      await api(`/api/rider/orders/${orderId}/complete`, { method: 'POST', body: payload });
      playChime('success');
      browserNotify('Delivery completed', `₹40 added to your earnings · ${shortId(orderId)}`);
      show('Delivered! ₹40 added to your earnings.', 'success');
      setSimulate(false);
      setLivePos(null);
      await refresh();
      return { ok: true };
    } catch (e: any) {
      await refresh();
      return { ok: false, error: e };
    } finally {
      setBusyAction('');
    }
  };

  const submitFail = async () => {
    if (!failOrder) return;
    const order = failOrder;
    const reason = failNote.trim() ? `${failReason}: ${failNote.trim()}` : failReason;
    setFailOrder(null);
    setFailNote('');
    setBusyAction(`${order.id}:fail`);
    try {
      await api(`/api/rider/orders/${order.id}/fail`, { method: 'POST', body: { reason } });
      setSimulate(false);
      playChime('warning');
      show('Delivery marked failed. Return the bottle to the shop.', 'warning');
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not update this delivery.', 'error');
      await refresh();
    } finally {
      setBusyAction('');
    }
  };

  const refreshAll = async () => {
    await refreshUser();
    await refresh();
  };

  if (loading && !data) {
    return <AppShell pageTitle="Rider jobs" pageSubtitle="Loading your trips…"><PageSkeleton cards={4} /></AppShell>;
  }
  if (error && !data) {
    return <AppShell pageTitle="Rider jobs"><ErrorState message={error.message} onRetry={() => void refresh()} /></AppShell>;
  }
  if (!data) return null;

  if (data.pending || !data.rider) {
    const blocked = data.pendingStatus === 'BLOCKED';
    return (
      <AppShell pageTitle="Rider jobs" pageSubtitle="Application status">
        <div className="mx-auto max-w-xl">
          <div className="card p-6 text-center lg:p-8">
            <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${blocked ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>
              {blocked ? <ShieldAlert size={32} /> : <Clock size={32} />}
            </span>
            <span className={`badge mt-4 ${blocked ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>{blocked ? 'BLOCKED' : 'PENDING APPROVAL'}</span>
            <h2 className="mt-2 font-display text-[28px] font-extrabold leading-tight">{blocked ? 'Your driver account is blocked' : 'Your driver account is not active yet'}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              {blocked
                ? 'This driver account is blocked. Contact support to review your details. You cannot go online while blocked.'
                : 'This driver account is not active right now. Contact support or refresh to check your account status.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button onClick={() => void refreshAll()} className="btn-primary px-5 text-sm"><RefreshCw size={16} /> Refresh status</button>
              <Link to="/profile" className="btn-secondary px-5 text-sm">View profile</Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const r = data.rider;
  const pageTitle = tab === 'earnings' ? 'Rider earnings' : 'Rider jobs';
  const pageSubtitle = `${r.name} · ${r.vehicleNo} · ${r.isOnline ? 'Online' : 'Offline'}`;

  return (
    <AppShell pageTitle={pageTitle} pageSubtitle={pageSubtitle} bottomSpace="nav">
      <div className="mx-auto max-w-6xl">
        {/* Rider header + online toggle */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-white p-3.5 shadow-[var(--shadow-soft)] lg:mb-5 lg:p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><Bike size={23} /></span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand">Delivery partner</p>
              <h2 className="truncate font-display text-xl font-extrabold leading-tight">{r.name}</h2>
              <p className="truncate text-xs text-muted">{r.vehicleNo} · {r.phone}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-page/70 px-3.5 py-2.5">
            <span className={`badge ${r.isOnline ? 'bg-success-soft text-success' : 'bg-white text-muted'}`}>{r.isOnline ? '● Online' : 'Offline'}</span>
            <ToggleSwitch checked={r.isOnline} onChange={toggleOnline} disabled={toggling || Boolean(activeOrder)} label="Go online for delivery jobs" />
            <span className="hidden text-xs font-bold sm:block">{activeOrder && r.isOnline ? 'Stay online till the trip ends' : r.isOnline ? 'Ready for jobs' : 'Go online'}</span>
          </div>
        </div>

        {tab === 'earnings' ? (
          <RiderEarningsTab data={data} />
        ) : (
          <>
            {/* Screen-on warning */}
            {r.isOnline && activeOrder && (
              <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold leading-relaxed ${wakeActive ? 'border-success/20 bg-success-soft/70 text-success' : 'border-warn/20 bg-warn-soft text-warn'}`}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70">{wakeActive ? <CheckCircle2 size={18} /> : <TriangleAlert size={18} />}</span>
                <span className="min-w-[220px] flex-1 text-xs sm:text-sm">
                  {wakeActive
                    ? 'Screen wake lock is on. Keep the Rapid Mandhu tab open and in front. If you lock the phone or switch apps, live location can pause.'
                    : wakeSupported
                      ? 'Keep this screen on during the trip. Without wake lock, locking the phone or switching apps can pause live location.'
                      : 'This browser cannot lock the screen. Keep the screen on and the app open during the trip, or location can pause.'}
                </span>
                {wakeSupported && !wakeActive && (
                  <button type="button" onClick={() => void acquireWake()} className="btn-secondary !min-h-10 shrink-0 border-warn/25 px-3 text-xs text-warn">
                    Keep screen on
                  </button>
                )}
              </div>
            )}

            {!r.isOnline ? (
              <div className="card p-6 text-center lg:p-10">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-soft text-brand"><Bike size={30} /></span>
                <h2 className="mt-4 font-display text-2xl font-extrabold">You are offline</h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">
                  Go online to see packed orders near you. Your location is shared with customers only while you are online and on an active trip.
                </p>
                <button type="button" onClick={() => void toggleOnline(true)} disabled={toggling} className="btn-primary mt-5 px-7">
                  {toggling ? <Spinner /> : <Play size={17} />} Go online
                </button>
              </div>
            ) : activeOrder ? (
              <div className="space-y-4">
                <ActiveTrip
                  order={activeOrder}
                  rider={r}
                  livePos={livePos}
                  allowPreview={allowPreview}
                  simulate={allowPreview && simulate}
                  geoError={geoError}
                  busy={busyAction}
                  onToggleSimulate={() => {
                    if (!allowPreview) return;
                    if (!simulate) simProgressRef.current = 0;
                    setSimulate((v) => !v);
                  }}
                  onPickup={() => void simpleAction(activeOrder.id, 'pickup')}
                  onArrive={() => void simpleAction(activeOrder.id, 'arrive')}
                  onFail={() => { setFailReason(FAIL_REASONS[0]); setFailNote(''); setFailOrder(activeOrder); }}
                  onComplete={(payload) => complete(activeOrder.id, payload)}
                />
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-white/60 px-4 py-3.5 text-xs leading-relaxed text-muted">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-page text-muted"><LockKeyhole size={17} /></span>
                  Finish this delivery to unlock the next ready order. One active trip at a time keeps every drop safe and on time.
                </div>
              </div>
            ) : (
              <>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold lg:text-2xl">Ready for pickup</h2>
                    <p className="mt-0.5 text-sm text-muted">Packed orders near you · first rider to claim gets the job</p>
                  </div>
                  <LiveDot label="Live" />
                </div>

                {data.available.length === 0 ? (
                  <EmptyState
                    icon={Bike}
                    title="No ready orders right now"
                    text="Stay online. This list refreshes every few seconds. A shop must pack an order before it appears here."
                    action={<span className="inline-flex items-center gap-2 text-xs font-semibold text-muted"><Spinner className="h-4 w-4 text-brand" /> Listening for orders…</span>}
                  />
                ) : (
                  <div className="stagger grid gap-3 lg:grid-cols-2 lg:gap-4">
                    {data.available.map((job) => (
                      <div key={job.id} className="card flex flex-col p-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-base font-extrabold text-white" style={{ background: 'linear-gradient(135deg, #5B2A86, #8B4FD1)' }}>
                            {initials(job.shopName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-display text-[17px] font-bold leading-tight">{job.shopName}</p>
                                <p className="mt-0.5 text-xs text-muted">{job.shopArea} · {formatKm(job.distanceToShopKm)} to shop</p>
                              </div>
                              <span className="badge shrink-0 bg-success-soft text-success">₹{job.fee} fee</span>
                            </div>
                            <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-ink/75">
                              <Store size={14} className="shrink-0 text-brand" />
                              <span className="truncate">{job.shopArea}</span>
                              <ArrowRight size={13} className="shrink-0 text-muted" />
                              <MapPin size={14} className="shrink-0 text-accent" />
                              <span className="truncate">{job.dropArea}</span>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-page/70 p-3 text-center">
                          <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted">Items</p><p className="font-display text-lg font-extrabold">{job.itemsCount}</p></div>
                          <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted">Drop distance</p><p className="font-display text-lg font-extrabold">{formatKm(job.dropDistanceKm)}</p></div>
                          <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted">{job.payMethod === 'CASH' ? 'Collect cash' : 'UPI at door'}</p><p className="font-display text-lg font-extrabold">{money(job.total)}</p></div>
                        </div>
                        <p className="mt-2 text-[11px] leading-relaxed text-muted">Packed at {formatTime(job.packedAt)}. The customer's full address and phone unlock after you claim.</p>
                        <button type="button" onClick={() => void claim(job.id)} disabled={busyAction === `${job.id}:claim`} className="btn-primary mt-3.5 w-full !min-h-[50px] text-sm">
                          {busyAction === `${job.id}:claim` ? <Spinner /> : <CheckCircle2 size={18} />} Claim order
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
              <TriangleAlert size={15} className="mt-0.5 shrink-0 text-warn" />
              <span><strong className="text-ink">Web app limit:</strong> live location needs this rider screen open and the phone awake. Locking the phone or switching apps can pause GPS; the customer then sees “last seen”. A wrapped Android app (Capacitor) with a foreground service removes this limit later.</span>
            </div>
          </>
        )}
      </div>

      <Modal open={!!failOrder} onClose={() => setFailOrder(null)} title="Can't complete this delivery?" subtitle={failOrder ? `${shortId(failOrder.id)} · ${failOrder.shopName}` : ''}>
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">The order becomes DELIVERY_FAILED. Take the bottle back to the shop. No money is collected from the customer.</p>
          <div>
            <span className="label">Reason</span>
            <div className="grid gap-2">
              {FAIL_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setFailReason(r)} className={`min-h-11 rounded-2xl border px-3 text-left text-sm font-bold transition ${failReason === r ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white hover:bg-page'}`}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="fail-note">Note (optional)</label>
            <input id="fail-note" className="input" value={failNote} onChange={(e) => setFailNote(e.target.value)} placeholder="e.g. Customer did not open the door" maxLength={120} />
          </div>
          <div className="flex gap-2.5">
            <button onClick={() => setFailOrder(null)} className="btn-secondary flex-1 text-sm">Go back</button>
            <button onClick={submitFail} className="btn-danger flex-1 text-sm"><X size={17} /> Mark failed</button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
