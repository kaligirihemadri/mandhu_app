import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

declare global {
  interface Window {
    google?: any;
  }
}

const SCRIPT_ID = 'google-gsi-script';
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let scriptPromise: Promise<void> | null = null;

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser.'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement('script');
    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => {
      scriptPromise = null;
      reject(new Error('Google sign-in script did not load. Check your connection and try again.'));
    }, { once: true });
  });
  return scriptPromise;
}

export function GoogleButton({
  clientId,
  onCredential,
  onError,
  disabled = false,
  label = 'Continue with Google',
}: {
  clientId: string;
  onCredential: (credential: string) => void | Promise<void>;
  onError?: (message: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const holder = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadError('');
    setReady(false);
    if (!clientId) return;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !holder.current || !window.google?.accounts?.id) return;
        const width = Math.min(360, Math.max(220, (holder.current.parentElement?.clientWidth ?? 360) - 4));
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response: { credential?: string }) => {
            if (!response?.credential) {
              onError?.('Google did not return a sign-in token. Try again.');
              return;
            }
            void onCredential(response.credential);
          },
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: 'popup',
        });
        holder.current.innerHTML = '';
        window.google.accounts.id.renderButton(holder.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          logo_alignment: 'left',
          width,
        });
        setReady(true);
      })
      .catch((error) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Google sign-in could not load.';
          setLoadError(message);
          onError?.(message);
        }
      });
    return () => { cancelled = true; };
  }, [clientId, onCredential, onError]);

  if (loadError) {
    return (
      <div className="rounded-2xl border border-warn/20 bg-warn-soft px-4 py-3 text-xs font-semibold leading-relaxed text-warn">
        <p className="flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> {loadError}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-secondary mt-2.5 !min-h-9 px-3 text-xs">
          <RefreshCw size={13} /> Reload page
        </button>
      </div>
    );
  }

  return (
    <div className={disabled ? 'pointer-events-none opacity-60' : ''} aria-label={label}>
      <div ref={holder} className="flex min-h-[44px] w-full justify-center overflow-hidden" />
      {!ready && (
        <div className="flex min-h-[44px] w-full items-center justify-center rounded-full border border-line bg-white text-sm font-bold text-muted">
          Loading Google sign-in…
        </div>
      )}
    </div>
  );
}
