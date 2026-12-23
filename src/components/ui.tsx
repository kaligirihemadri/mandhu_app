import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title,
  text,
  action,
  compact = false,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-white/70 text-center ${compact ? 'px-4 py-7' : 'px-6 py-12'}`}>
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <Icon size={26} />
      </span>
      <h3 className="mt-4 font-display text-lg font-bold">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-3 flex items-end justify-between gap-3 ${className}`}>
      <div>
        <h2 className="font-display text-xl font-bold lg:text-2xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'brand',
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: 'brand' | 'accent' | 'green' | 'blue' | 'amber';
}) {
  const tones: Record<string, string> = {
    brand: 'bg-brand-soft text-brand',
    accent: 'bg-accent-soft text-accent',
    green: 'bg-success-soft text-success',
    blue: 'bg-info-soft text-info',
    amber: 'bg-warn-soft text-warn',
  };
  return (
    <div className="card-flat flex items-center gap-3 p-3.5 lg:p-4">
      {Icon && (
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tones[tone]}`}>
          <Icon size={21} />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold uppercase tracking-wide text-muted">{label}</p>
        <p className="font-display text-xl font-extrabold leading-tight lg:text-2xl">{value}</p>
        {hint && <p className="truncate text-[11px] font-medium text-muted">{hint}</p>}
      </div>
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition disabled:opacity-50 ${checked ? 'bg-brand' : 'bg-line'}`}
    >
      <span className={`absolute h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-7' : 'translate-x-1'}`} />
    </button>
  );
}

export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="space-y-4">
      <div className="skeleton h-36 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-20 w-full" />)}
      </div>
      <div className={`grid gap-4 ${cards > 2 ? 'lg:grid-cols-2' : ''}`}>
        {Array.from({ length: cards }).map((_, i) => <div key={i} className="skeleton h-44 w-full rounded-3xl" />)}
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
        <Inbox size={26} />
      </span>
      <h2 className="mt-4 font-display text-xl font-bold">Could not load this screen</h2>
      <p className="mt-1 max-w-sm text-sm text-muted">{message}</p>
      {onRetry && <button onClick={onRetry} className="btn-primary mt-5">Try again</button>}
    </div>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      aria-hidden="true"
    />
  );
}

export function LiveDot({ label = 'Live updates' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success">
      <span className="h-1.5 w-1.5 rounded-full bg-success animate-soft-pulse" />
      {label}
    </span>
  );
}
