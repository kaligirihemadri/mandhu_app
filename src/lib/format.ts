import type { OrderStatus, Role, StateRules } from '../../shared/types';

export function initials(name: string): string {
  const parts = (name || '?').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

export function shortId(id: string): string {
  return `#${(id || '').replace(/^ord-/, '').slice(-6).toUpperCase()}`;
}

export function timeAgo(ts: number | null | undefined, now = Date.now()): string {
  if (!ts) return 'not yet';
  const sec = Math.max(0, Math.floor((now - ts) / 1000));
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  return `${Math.floor(min / 60)} hr ago`;
}

export function formatTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  }).format(new Date(ts));
}

export function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  }).format(new Date(ts));
}

export function formatDay(day: string): string {
  const d = new Date(`${day}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return day;
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
}

export function istNowClient(): { day: string; minutes: number } {
  const d = new Date(Date.now() + 330 * 60 * 1000);
  return { day: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export function servicePauseReason(rules: StateRules | null | undefined): string | null {
  if (!rules) return null;
  const { day, minutes } = istNowClient();
  if (!rules.deliveryEnabled) return 'Delivery is switched off right now.';
  if (rules.dryDays.includes(day)) return 'Today is a dry day. Ordering is paused.';
  const [oh, om] = rules.openTime.split(':').map(Number);
  const [ch, cm] = rules.closeTime.split(':').map(Number);
  const start = (oh || 0) * 60 + (om || 0);
  const end = (ch || 0) * 60 + (cm || 0);
  const open = start === end ? true : start < end ? minutes >= start && minutes <= end : minutes >= start || minutes <= end;
  if (!open) return `Ordering is open from ${rules.openTime} to ${rules.closeTime}.`;
  return null;
}

export function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function roleLabel(role: Role): string {
  return role === 'shop' ? 'Wine shop partner' : role === 'rider' ? 'Delivery partner' : role === 'admin' ? 'Admin' : 'Customer';
}

export function statusTone(status: OrderStatus): string {
  switch (status) {
    case 'DELIVERED': return 'bg-success-soft text-success';
    case 'REJECTED':
    case 'CANCELLED':
    case 'DELIVERY_FAILED':
    case 'RETURNED': return 'bg-danger-soft text-danger';
    case 'ARRIVED': return 'bg-accent-soft text-accent';
    case 'PICKED_UP':
    case 'RIDER_ASSIGNED': return 'bg-info-soft text-info';
    case 'PLACED': return 'bg-warn-soft text-warn';
    default: return 'bg-brand-soft text-brand';
  }
}

export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}
