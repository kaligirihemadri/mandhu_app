import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Bike, CheckCircle2, Clock, KeyRound, MapPin, PackageCheck, Phone, ReceiptText,
  RefreshCw, ShieldAlert, Store, TriangleAlert, XCircle,
} from 'lucide-react';
import type { Order, OrderRider, OrderStatus } from '../../shared/types';
import { PAY_METHOD_LABELS, STATUS_HINTS, STATUS_LABELS, money } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { useAuthConfig } from '../lib/config';
import { usePoll, useNow } from '../lib/hooks';
import { api } from '../lib/api';
import { browserNotify, playChime } from '../lib/sound';
import { useToast } from '../lib/toast';
import { countdown, formatDateTime, formatTime, initials, shortId, statusTone, timeAgo } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { MapView } from '../components/MapView';
import { StatusTimeline } from '../components/StatusTimeline';
import { Modal } from '../components/Modal';
import { QrCode, upiLink } from '../components/QrCode';
import { EmptyState, ErrorState, PageSkeleton, Spinner } from '../components/ui';

const FAILED: OrderStatus[] = ['REJECTED', 'CANCELLED', 'DELIVERY_FAILED', 'RETURNED'];
const REPORT_CATEGORIES = ['Missing item', 'Wrong item', 'Late delivery', 'Rider behaviour', 'Other'];

function CodeCard({ order }: { order: Order }) {
  const digits = (order.code ?? '••••').split('');
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-dashed border-line bg-brand-soft/50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white"><KeyRound size={17} /></span>
          <div>
            <p className="text-sm font-extrabold leading-tight">Your delivery code</p>
            <p className="text-[11px] text-muted">Share only at delivery</p>
          </div>
        </div>
        <span className="badge bg-white text-brand">4 digits</span>
      </div>
      <div className="px-4 py-4">
        {order.codeLocked ? (
          <div className="rounded-2xl bg-danger-soft px-4 py-3 text-center text-sm font-bold text-danger">
            Code locked after 5 wrong attempts. Contact support for help.
          </div>
        ) : (
          <div className="flex justify-center gap-2 sm:gap-3">
            {digits.map((d, i) => (
              <span key={i} className="flex h-16 w-14 items-center justify-center rounded-2xl border-2 border-brand/15 bg-brand-soft/60 font-display text-[34px] font-extrabold text-brand sm:h-[70px] sm:w-16">
                {d}
              </span>
            ))}
          </div>
        )}
        <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
          Share the code only after the rider checks your ID and you pay. Never share it on a call.
        </p>
      </div>
    </div>
  );
}

function RiderCard({ rider, now, status }: { rider: OrderRider; now: number; status: OrderStatus }) {
  return (
    <div className="card-flat flex items-center gap-3 p-3.5">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft font-display text-base font-extrabold text-brand">
        {initials(rider.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-muted">Your delivery partner</p>
        <p className="truncate text-[15px] font-extrabold">{rider.name}</p>
        <p className="truncate text-xs text-muted">{rider.vehicleNo} · {status === 'RIDER_ASSIGNED' ? 'Heading to shop' : status === 'ARRIVED' ? 'At your door' : 'On the way'}</p>
        <p className="mt-0.5 text-[11px] text-muted">Location updated {timeAgo(rider.lastSeen, now)}</p>
      </div>
      <a href={`tel:${rider.phone}`} className="btn-primary !min-h-11 shrink-0 px-3.5 text-sm" aria-label={`Call ${rider.name}`}>
        <Phone size={16} /> Call
      </a>
    </div>
  );
}

function ItemsCard({ order }: { order: Order }) {
  return (
    <div className="card p-4 lg:p-5">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><ReceiptText size={17} /></span>
        <div>
          <p className="text-sm font-extrabold leading-tight">Order summary</p>
          <p className="text-[11px] text-muted">{order.shopName} · {formatDateTime(order.createdAt)}</p>
        </div>
      </div>
      <div className="space-y-2.5">
        {order.items.map((item) => (
          <div key={item.productId} className="flex items-start justify-between gap-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-bold">{item.brandName}</p>
              <p className="text-xs text-muted">{item.sizeMl} ml × {item.qty} · {money(item.unitPrice)} each</p>
            </div>
            <span className="shrink-0 font-bold">{money(item.unitPrice * item.qty)}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2 border-t border-dashed border-line pt-3 text-sm">
        <div className="flex justify-between"><span className="text-muted">Item total</span><span className="font-semibold">{money(order.itemsTotal)}</span></div>
        <div className="flex justify-between"><span className="text-muted">Delivery fee</span><span className="font-semibold">{money(order.deliveryFee)}</span></div>
        <div className="flex justify-between"><span className="text-muted">Platform fee</span><span className="font-semibold">{money(order.platformFee)}</span></div>
        <div className="flex items-center justify-between border-t border-dashed border-line pt-2.5">
          <span className="font-display text-base font-bold">Total</span>
          <span className="font-display text-2xl font-extrabold">{money(order.total)}</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">Payment</span>
          <span className={`badge ${order.paid ? 'bg-success-soft text-success' : 'bg-warn-soft text-warn'}`}>
            {order.paid ? 'Paid' : 'Pay at door'} · {PAY_METHOD_LABELS[order.payMethod]}
          </span>
        </div>
      </div>
      <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-page/70 px-3.5 py-3">
        <MapPin size={16} className="mt-0.5 shrink-0 text-brand" />
        <div className="text-xs leading-relaxed">
          <p className="font-extrabold">Delivering to</p>
          <p className="text-muted">{order.dropText}{order.dropLandmark ? `, ${order.dropLandmark}` : ''}</p>
        </div>
      </div>
    </div>
  );
}

function PaymentReminder({ order, onShowQr, canUpi }: { order: Order; onShowQr: () => void; canUpi: boolean }) {
  if (order.paid) return null;
  const showable = ['RIDER_ASSIGNED', 'PICKED_UP', 'ARRIVED'].includes(order.status);
  if (!showable) return null;
  return (
    <div className="card-flat flex items-center gap-3 p-3.5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${order.payMethod === 'UPI' ? 'bg-info-soft text-info' : 'bg-success-soft text-success'}`}>
        {order.payMethod === 'UPI' ? <span className="text-lg font-extrabold">UPI</span> : <span className="text-lg font-extrabold">₹</span>}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-muted">Pay at the door</p>
        <p className="text-sm font-extrabold">{money(order.total)} · {order.payMethod === 'UPI' ? 'UPI' : 'Cash'}</p>
        <p className="text-[11px] text-muted">{order.payMethod === 'UPI' ? (canUpi ? 'Scan the QR when the rider arrives.' : 'UPI is not available right now. Pay cash to the rider.') : 'Keep exact change ready for the rider.'}</p>
      </div>
      {order.payMethod === 'UPI' && canUpi && (
        <button onClick={onShowQr} className="btn-secondary !min-h-11 shrink-0 px-3 text-xs">Show QR</button>
      )}
    </div>
  );
}

export function TrackPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { config } = useAuthConfig();
  const upiId = config.upiId;
  const { show } = useToast();
  const now = useNow(1000);
  const { data, error, loading, refresh } = usePoll<{ order: Order }>(
    `track:${id ?? 'none'}:${user?.id ?? ''}`,
    () => api<{ order: Order }>(`/api/orders/${id}`),
    2000,
  );
  const order = data?.order;
  const [qrOpen, setQrOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState(REPORT_CATEGORIES[0]);
  const [reportNote, setReportNote] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const prevStatus = useRef<OrderStatus | null>(null);

  useEffect(() => {
    if (!order) return;
    const previous = prevStatus.current;
    if (previous && previous !== order.status) {
      if (FAILED.includes(order.status)) playChime('warning');
      else if (order.status === 'DELIVERED') playChime('success');
      else playChime('update');
      browserNotify(`Order ${STATUS_LABELS[order.status]}`, `${order.shopName} · ${shortId(order.id)}`);
      show(STATUS_LABELS[order.status], order.status === 'DELIVERED' ? 'success' : FAILED.includes(order.status) ? 'warning' : 'info');
    }
    prevStatus.current = order.status;
  }, [order, show]);

  const cancelOrder = async () => {
    if (!order) return;
    if (!window.confirm('Cancel this order? The shop has not accepted it yet.')) return;
    setCancelBusy(true);
    try {
      await api(`/api/orders/${order.id}/cancel`, { method: 'POST', body: { reason: 'Cancelled by customer' } });
      show('Order cancelled.', 'info');
      await refresh();
    } catch (e: any) {
      show(e?.message ?? 'Could not cancel the order.', 'error');
      await refresh();
    } finally {
      setCancelBusy(false);
    }
  };

  const submitReport = async () => {
    if (!order) return;
    if (reportNote.trim().length < 3) {
      show('Tell us what went wrong.', 'warning');
      return;
    }
    setReportBusy(true);
    try {
      await api(`/api/orders/${order.id}/report`, { method: 'POST', body: { category: reportCategory, note: reportNote.trim() } });
      setReportOpen(false);
      setReportNote('');
      show('Problem reported. We will check it.', 'success');
    } catch (e: any) {
      show(e?.message ?? 'Could not send the report.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const customHeader = (
    <>
      <button onClick={() => navigate('/orders')} className="icon-btn !h-10 !w-10" aria-label="Back to orders">
        <ArrowLeft size={19} />
      </button>
      <span className="min-w-0 flex-1 text-center">
        <span className="block text-[10px] font-extrabold uppercase tracking-wide text-muted">Track order</span>
        <span className="block truncate text-sm font-extrabold">{order ? shortId(order.id) : 'Loading…'}</span>
      </span>
      <button onClick={() => void refresh()} className="icon-btn !h-10 !w-10" aria-label="Refresh order">
        <RefreshCw size={17} />
      </button>
    </>
  );

  if (loading && !data) {
    return (
      <AppShell pageTitle="Track order" mobileHeader={customHeader} bottomSpace="nav">
        <div className="mx-auto max-w-5xl"><PageSkeleton cards={3} /></div>
      </AppShell>
    );
  }
  if (error && !data) {
    return (
      <AppShell pageTitle="Track order" mobileHeader={customHeader}>
        <ErrorState message={error.message} onRetry={() => void refresh()} />
      </AppShell>
    );
  }
  if (!order) {
    return (
      <AppShell pageTitle="Track order" mobileHeader={customHeader}>
        <EmptyState icon={ReceiptText} title="Order not found" text="We could not find this order in your account." action={<Link to="/orders" className="btn-primary">Back to orders</Link>} />
      </AppShell>
    );
  }

  const isFailed = FAILED.includes(order.status);
  const isDelivered = order.status === 'DELIVERED';
  const riderLoc = order.rider && order.rider.lat != null && order.rider.lng != null
    ? { lat: order.rider.lat, lng: order.rider.lng! }
    : null;
  const respondLeft = order.respondBy ? order.respondBy - now : 0;

  const heroTitle = order.status === 'ARRIVED' ? 'Rider is at your door' : STATUS_LABELS[order.status];
  const etaMain = order.status === 'ARRIVED'
    ? 'At door'
    : order.status === 'PICKED_UP' || order.status === 'RIDER_ASSIGNED'
      ? `${order.etaMins ?? '—'} min`
      : order.status === 'PACKED'
        ? 'Finding rider'
        : `~${order.etaMins ?? '—'} min`;
  const etaCaption = order.status === 'ARRIVED' ? 'Keep ID and payment ready'
    : order.status === 'PICKED_UP' || order.status === 'RIDER_ASSIGNED' ? 'Estimated arrival'
      : order.status === 'PACKED' ? 'Rider will be assigned soon'
        : 'Estimated total time';
  const HeroIcon = order.status === 'ARRIVED' ? MapPin : order.status === 'PICKED_UP' || order.status === 'RIDER_ASSIGNED' ? Bike : order.status === 'PACKED' ? PackageCheck : Store;

  const headerTitle = `Order ${shortId(order.id)}`;
  const headerSubtitle = `${order.shopName} · placed ${formatTime(order.createdAt)}`;

  return (
    <AppShell pageTitle={headerTitle} pageSubtitle={headerSubtitle} mobileHeader={customHeader} bottomSpace="nav">
      <div className="mx-auto max-w-6xl">
        {isFailed ? (
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="card p-5 text-center lg:p-8">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-danger-soft text-danger"><XCircle size={32} /></span>
              <span className={`badge mt-4 ${statusTone(order.status)}`}>{STATUS_LABELS[order.status]}</span>
              <h2 className="mt-2 font-display text-[28px] font-extrabold leading-tight">{STATUS_LABELS[order.status]}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
                {order.rejectReason || order.cancelReason || order.failReason || STATUS_HINTS[order.status]}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-muted">
                {order.status === 'REJECTED' || order.status === 'CANCELLED' || order.status === 'RETURNED'
                  ? 'Your bottles went back to the shop. No money was taken.'
                  : 'The bottle goes back to the shop with the rider. No money was taken.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <Link to={`/store/${order.shopId}`} className="btn-primary px-5 text-sm">Order again</Link>
                <Link to="/" className="btn-secondary px-5 text-sm">Browse other shops</Link>
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <ItemsCard order={order} />
              <div className="card p-4 lg:p-5">
                <h3 className="mb-3 text-sm font-extrabold">Order progress</h3>
                <StatusTimeline order={order} />
              </div>
            </div>
          </div>
        ) : isDelivered ? (
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="card overflow-hidden">
              <div className="relative p-5 text-center text-white lg:p-8" style={{ background: 'linear-gradient(130deg, #14532d 0%, #15803d 55%, #22a35a 100%)' }}>
                <span className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white/15 backdrop-blur"><CheckCircle2 size={34} /></span>
                <h2 className="mt-3 font-display text-[30px] font-extrabold leading-tight">Delivered!</h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-white/80">
                  Your order from {order.shopName} reached {order.dropText}. Paid {money(order.total)} by {order.payMethod === 'CASH' ? 'cash' : 'UPI'}.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 p-4">
                <Link to={`/store/${order.shopId}`} className="btn-primary px-5 text-sm">Order again</Link>
                <button onClick={() => setReportOpen(true)} className="btn-secondary px-5 text-sm">Report a problem</button>
                <Link to="/orders" className="btn-ghost px-4 text-sm">All orders</Link>
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <ItemsCard order={order} />
              <div className="card p-4 lg:p-5">
                <h3 className="mb-3 text-sm font-extrabold">Order progress</h3>
                <StatusTimeline order={order} />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-start lg:gap-6 lg:space-y-0">
            <div className="space-y-4">
              {/* Live status hero */}
              <section className="relative overflow-hidden rounded-[28px] p-5 text-white shadow-[var(--shadow-float)] lg:p-6" style={{ background: 'linear-gradient(125deg, #3d1b5e 0%, #5b2a86 52%, #8447c8 100%)' }}>
                <span className="absolute -right-12 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
                <span className="absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-accent/25 blur-3xl" />
                <div className="relative flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/80 backdrop-blur">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#7dffa8] animate-soft-pulse" /> Live order · {shortId(order.id)}
                    </span>
                    <h2 className="mt-3 font-display text-[28px] font-extrabold leading-tight lg:text-[34px]">{heroTitle}</h2>
                    <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/75">{STATUS_HINTS[order.status]}</p>
                  </div>
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur lg:h-16 lg:w-16">
                    <HeroIcon size={28} />
                  </span>
                </div>
                <div className="relative mt-5 flex items-end justify-between gap-4 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-white/60">{etaCaption}</p>
                    <p className="font-display text-2xl font-extrabold leading-tight">{etaMain}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-white/60">Pay at door</p>
                    <p className="font-display text-2xl font-extrabold leading-tight">{money(order.total)}</p>
                  </div>
                </div>
              </section>

              {/* Live map */}
              <div className="card overflow-hidden p-2 lg:p-3">
                <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
                  <div>
                    <p className="text-sm font-extrabold">Rider location</p>
                    <p className="text-[11px] text-muted">
                      {riderLoc ? `Updated ${timeAgo(order.rider?.lastSeen, now)}` : order.riderId ? 'Waiting for the rider location…' : 'The map starts moving when a rider is assigned.'}
                    </p>
                  </div>
                  {riderLoc ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success">
                      <span className="h-1.5 w-1.5 rounded-full bg-success animate-soft-pulse" /> Live
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-page px-2.5 py-1 text-[11px] font-bold text-muted"><Clock size={12} /> Waiting</span>
                  )}
                </div>
                <MapView
                  shop={{ lat: order.shopLat, lng: order.shopLng, name: order.shopName }}
                  drop={{ lat: order.dropLat, lng: order.dropLng, label: 'Your address' }}
                  rider={riderLoc ? { ...riderLoc, label: order.rider?.name ?? 'Rider' } : null}
                  className="h-[300px] lg:h-[420px]"
                />
                <p className="px-2 pb-1 pt-2 text-[11px] leading-relaxed text-muted">
                  Location comes from the rider's app. If the rider's screen is off, the pin may stop. “Updated” shows the last update.
                </p>
              </div>

              <div className="card hidden p-4 lg:block lg:p-5">
                <h3 className="mb-3 text-sm font-extrabold">Order progress</h3>
                <StatusTimeline order={order} />
              </div>
            </div>

            <div className="space-y-4">
              {order.status === 'PLACED' && (
                <div className="card-flat flex flex-wrap items-center gap-3 border-warn/20 bg-warn-soft/60 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-soft text-warn"><Clock size={19} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-warn">Shop responds in {countdown(Math.max(0, respondLeft))}</p>
                    <p className="text-[11px] leading-snug text-warn/80">If the shop does not reply in 3 minutes, the order is cancelled and stock goes back.</p>
                  </div>
                  <button onClick={cancelOrder} disabled={cancelBusy || respondLeft <= 0} className="btn-secondary !min-h-10 shrink-0 border-warn/25 px-3 text-xs text-warn">
                    {cancelBusy ? <Spinner className="h-4 w-4" /> : null} Cancel order
                  </button>
                </div>
              )}

              <CodeCard order={order} />

              {order.rider ? (
                <RiderCard rider={order.rider} now={now} status={order.status} />
              ) : (
                <div className="card-flat flex items-center gap-3 bg-page/70 p-3.5 text-sm text-muted">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand"><Bike size={19} /></span>
                  <span className="text-xs leading-relaxed">
                    <strong className="block text-sm text-ink">{order.status === 'PACKED' ? 'Looking for a nearby rider' : 'Rider not assigned yet'}</strong>
                    Rider details appear here once someone accepts your order.
                  </span>
                </div>
              )}

              <PaymentReminder order={order} onShowQr={() => setQrOpen(true)} canUpi={Boolean(upiId)} />
              <ItemsCard order={order} />

              <div className="card p-4 lg:hidden">
                <h3 className="mb-3 text-sm font-extrabold">Order progress</h3>
                <StatusTimeline order={order} />
              </div>

              <div className="rounded-2xl border border-line bg-white/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
                <strong className="text-ink">Need help?</strong> Call the rider or shop from this page. For a missing or wrong item, tap “Report a problem”. We read every report.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* UPI QR modal */}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Pay by UPI at the door" subtitle={`Order ${shortId(order.id)} · ${money(order.total)}`}>
        <div className="flex flex-col items-center text-center">
          {upiId ? (
            <>
              <div className="rounded-3xl border border-line bg-white p-3 shadow-sm">
                <QrCode value={upiLink(order.total, order.id, upiId)} size={210} />
              </div>
              <p className="mt-4 font-display text-3xl font-extrabold">{money(order.total)}</p>
              <p className="mt-1 text-sm text-muted">BottleRoute · UPI at the door</p>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">
                Scan this QR and pay the exact amount. Pay only after the rider checks your ID. Show the payment screen to the rider.
              </p>
            </>
          ) : (
            <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm font-semibold leading-relaxed text-warn">
              UPI payment is not set up yet. Pay cash to the rider at the door.
            </p>
          )}
          <button onClick={() => setQrOpen(false)} className="btn-primary mt-5 w-full">Done</button>
        </div>
      </Modal>

      {/* Report problem modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report a problem" subtitle={`Order ${shortId(order.id)} · ${order.shopName}`}>
        <div className="space-y-4">
          <div>
            <span className="label">What went wrong?</span>
            <div className="flex flex-wrap gap-2">
              {REPORT_CATEGORIES.map((c) => (
                <button key={c} type="button" onClick={() => setReportCategory(c)} className={`chip ${reportCategory === c ? 'chip-active' : ''}`}>{c}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="report-note">Tell us more</label>
            <textarea id="report-note" className="input min-h-28 resize-none" value={reportNote} onChange={(e) => setReportNote(e.target.value)} placeholder="Example: One bottle was missing from the bag." maxLength={400} />
          </div>
          <button onClick={submitReport} disabled={reportBusy} className="btn-primary w-full">
            {reportBusy ? <Spinner /> : <ShieldAlert size={17} />} Send report
          </button>
        </div>
      </Modal>
    </AppShell>
  );
}
