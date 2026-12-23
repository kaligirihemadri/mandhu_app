import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastType = 'info' | 'success' | 'error' | 'warning';
interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

const ToastContext = createContext<{ show: (message: string, type?: ToastType) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((message: string, type: ToastType = 'info') => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { id, type, message }]);
    window.setTimeout(() => dismiss(id), type === 'error' ? 5200 : 3800);
  }, [dismiss]);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[120] flex flex-col items-center gap-2 px-4 lg:inset-x-auto lg:right-6 lg:top-5 lg:items-end">
        {items.map((t) => {
          const styles: Record<ToastType, string> = {
            success: 'border-success/20 bg-white text-ink',
            error: 'border-danger/20 bg-white text-ink',
            warning: 'border-warn/20 bg-white text-ink',
            info: 'border-brand/20 bg-white text-ink',
          };
          const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' ? XCircle : t.type === 'warning' ? AlertTriangle : Info;
          const iconColor = t.type === 'success' ? 'text-success' : t.type === 'error' ? 'text-danger' : t.type === 'warning' ? 'text-warn' : 'text-brand';
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto fade-enter flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 shadow-[var(--shadow-float)] ${styles[t.type]}`}
            >
              <Icon size={19} className={`mt-0.5 shrink-0 ${iconColor}`} />
              <p className="flex-1 text-sm font-semibold leading-snug">{t.message}</p>
              <button onClick={() => dismiss(t.id)} className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-page" aria-label="Close message">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
