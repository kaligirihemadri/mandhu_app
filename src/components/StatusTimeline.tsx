import { Check } from 'lucide-react';
import type { Order, OrderStatus } from '../../shared/types';
import { formatTime } from '../lib/format';

const STEPS: { status: OrderStatus; label: string; timeKey: keyof Order }[] = [
  { status: 'PLACED', label: 'Order placed', timeKey: 'createdAt' },
  { status: 'ACCEPTED', label: 'Shop accepted', timeKey: 'acceptedAt' },
  { status: 'PACKED', label: 'Packed and sealed', timeKey: 'packedAt' },
  { status: 'RIDER_ASSIGNED', label: 'Rider assigned', timeKey: 'assignedAt' },
  { status: 'PICKED_UP', label: 'Picked up — on the way', timeKey: 'pickedAt' },
  { status: 'ARRIVED', label: 'Rider at your door', timeKey: 'arrivedAt' },
  { status: 'DELIVERED', label: 'Delivered', timeKey: 'deliveredAt' },
];

const ORDER_INDEX: Partial<Record<OrderStatus, number>> = {
  PLACED: 0, ACCEPTED: 1, PACKED: 2, RIDER_ASSIGNED: 3, PICKED_UP: 4, ARRIVED: 5, DELIVERED: 6,
};

export function StatusTimeline({ order }: { order: Order }) {
  const currentIndex = ORDER_INDEX[order.status] ?? -1;
  const failed = ['REJECTED', 'CANCELLED', 'DELIVERY_FAILED', 'RETURNED'].includes(order.status);

  return (
    <ol className="relative">
      {STEPS.map((step, index) => {
        const time = order[step.timeKey] as number | null | undefined;
        const done = currentIndex > index || (order.status === 'DELIVERED');
        const active = currentIndex === index && !failed;
        const reached = done || active || Boolean(time);
        const isLast = index === STEPS.length - 1;
        return (
          <li key={step.status} className="relative flex gap-3 pb-4 last:pb-0">
            {!isLast && (
              <span
                className={`absolute left-[13px] top-7 h-[calc(100%-18px)] w-0.5 rounded-full ${done ? 'bg-brand' : 'bg-line'}`}
                aria-hidden="true"
              />
            )}
            <span
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-extrabold transition ${
                done
                  ? 'border-brand bg-brand text-white'
                  : active
                    ? 'border-brand bg-white text-brand animate-pulse-ring'
                    : 'border-line bg-white text-muted/50'
              }`}
            >
              {done ? <Check size={14} strokeWidth={3} /> : index + 1}
            </span>
            <div className="flex min-w-0 flex-1 items-start justify-between gap-2 pt-0.5">
              <span className={`text-sm font-bold ${reached ? 'text-ink' : 'text-muted/55'}`}>{step.label}</span>
              {reached && time ? <span className="shrink-0 text-xs font-medium text-muted">{formatTime(time)}</span> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
