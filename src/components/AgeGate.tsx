import { useState } from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Logo } from './Logo';
import { BottleArt } from './BottleArt';

const STORAGE_KEY = 'br_age_ok_v1';

export function AgeGate() {
  const [accepted, setAccepted] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
  });
  const [declined, setDeclined] = useState(false);

  if (accepted) return null;

  const accept = () => {
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch { /* ignore */ }
    setAccepted(true);
  };

  return (
    <div className="fixed inset-0 z-[200] overflow-y-auto bg-brand-dark text-white">
      <div className="grid min-h-dvh lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex" style={{ background: 'linear-gradient(145deg, #3d1b5e 0%, #5b2a86 55%, #7d3fbd 100%)' }}>
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-28 -left-16 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative"><Logo light /></div>
          <div className="relative max-w-lg">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-white/60">Demo project · 21+ only</p>
            <h1 className="mt-4 font-display text-5xl font-extrabold leading-[1.05] text-balance">
              Drinks at your door.<br /><span className="text-[#ffb18f]">In minutes.</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-white/75">
              Choose a nearby wine shop, add a bottle, pay at the door and follow your rider live on the map.
            </p>
            <div className="mt-8 flex items-end gap-3">
              {(['whisky', 'wine', 'beer', 'gin'] as const).map((c, i) => (
                <div key={c} className="rounded-3xl bg-white/10 p-3 backdrop-blur" style={{ transform: `rotate(${(i - 1.5) * 4}deg)` }}>
                  <BottleArt category={c} label={c} className="h-24 w-16" />
                </div>
              ))}
            </div>
          </div>
          <p className="relative max-w-md text-xs leading-relaxed text-white/50">
            Alcohol is for adults only. This is a student demo with fake shops and test orders. Online sale and home delivery need state Excise permission. Never drink and drive.
          </p>
        </div>

        <div className="flex items-center justify-center p-4 sm:p-8" style={{ background: 'linear-gradient(160deg, #3d1b5e 0%, #5b2a86 100%)' }}>
          <div className="fade-enter w-full max-w-md rounded-[32px] bg-white p-6 text-ink shadow-2xl sm:p-8">
            <div className="lg:hidden"><Logo /></div>
            {!declined ? (
              <>
                <span className="badge mt-6 bg-accent-soft text-accent lg:mt-0">
                  <ShieldAlert size={13} /> 21+ only
                </span>
                <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">Are you 21 or older?</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  You must be of legal drinking age in your state to enter. You will show a valid government ID at the door before delivery.
                </p>
                <div className="mt-6 grid gap-3">
                  <button onClick={accept} className="btn-primary w-full">
                    Yes, I am 21 or older
                  </button>
                  <button onClick={() => setDeclined(true)} className="btn-secondary w-full">
                    No, I am under 21
                  </button>
                </div>
                <div className="mt-6 rounded-2xl bg-page p-4 text-xs leading-relaxed text-muted">
                  <strong className="text-ink">Demo only:</strong> all shops, users, orders and payments are test data. No real alcohol is sold and no real money moves.
                </div>
              </>
            ) : (
              <>
                <span className="badge mt-6 bg-danger-soft text-danger lg:mt-0">Access blocked</span>
                <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">Sorry, you must be 21+</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  This app is only for adults of legal drinking age. Please close this page. You can come back when you are 21 or older.
                </p>
                <button onClick={() => setDeclined(false)} className="btn-secondary mt-6 w-full">
                  <ArrowLeft size={17} /> I made a mistake
                </button>
              </>
            )}
            <p className="mt-5 text-center text-[11px] leading-relaxed text-muted">
              Never drink and drive. Alcohol is injurious to health.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
