import { useState, type ReactNode } from 'react';
import { Check, FileText, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Logo } from './Logo';
import { UserAgreementModal } from './UserAgreement';
import { Spinner } from './ui';

const RULES = [
  'I am 21 years or older. I will show a valid government photo ID at the door before delivery.',
  'I will not share my 4-digit delivery code before the rider checks my ID and collects payment.',
  'I will not order alcohol for anyone under 21, for an intoxicated person, or for resale.',
  'I will not drink and drive. Alcohol is injurious to health.',
  'I accept the Terms & Rules and Privacy Policy, including location use for delivery and live rider tracking.',
  'I will pay the full order amount at the door by cash or UPI after the ID check.',
];

export function ConsentTick({
  checked, onClick, children,
}: {
  checked: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${checked ? 'border-success/40 bg-success-soft/60' : 'border-line bg-white hover:bg-page'}`}
    >
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${checked ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>
        {checked ? <Check size={13} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 flex-1 text-[13px] font-semibold leading-relaxed">{children}</span>
    </button>
  );
}

export function AgreementGate() {
  const { user, acceptTerms, logout } = useAuth();
  const [age21, setAge21] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAgreement, setShowAgreement] = useState(false);

  if (!user || user.termsAccepted || user.role === 'admin') return null;

  const submit = async () => {
    if (!age21 || !terms) {
      setError('Tick both boxes to continue.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await acceptTerms();
    } catch (e: any) {
      setError(e?.message ?? 'Could not save your acceptance. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[190] overflow-y-auto bg-brand-dark">
      <div className="flex min-h-dvh items-center justify-center p-4 sm:p-8" style={{ background: 'linear-gradient(160deg, #3d1b5e 0%, #5b2a86 100%)' }}>
        <div className="fade-enter w-full max-w-xl rounded-[32px] bg-white p-5 text-ink shadow-2xl sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <Logo />
            <span className="badge bg-accent-soft text-accent"><ShieldAlert size={13} /> 21+ only</span>
          </div>
          <h1 className="mt-5 font-display text-[28px] font-extrabold leading-tight sm:text-[32px]">Before you continue</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Welcome, {user.name}. Read the rules and tick both boxes to enter the {user.role === 'shop' ? 'shop' : user.role === 'rider' ? 'driver' : 'customer'} app.
          </p>

          <div className="mt-4 space-y-2 rounded-2xl bg-page/70 p-4 text-[12.5px] leading-relaxed text-ink/80">
            {RULES.map((rule) => (
              <p key={rule} className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                <span>{rule}</span>
              </p>
            ))}
          </div>

          <div className="mt-4 space-y-2.5">
            <ConsentTick checked={age21} onClick={() => { setAge21((v) => !v); setError(''); }}>
              I confirm that I am <strong>21 years or older</strong>.
            </ConsentTick>
            <ConsentTick checked={terms} onClick={() => { setTerms((v) => !v); setError(''); }}>
              I accept the <strong>User Agreement</strong>, <strong>Terms &amp; Rules</strong>, <strong>Privacy Policy</strong> and age limits.
            </ConsentTick>
            <button
              type="button"
              onClick={() => setShowAgreement(true)}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white text-xs font-bold text-brand hover:bg-page"
            >
              <FileText size={14} /> Read user agreement
            </button>
          </div>
          <UserAgreementModal open={showAgreement} onClose={() => setShowAgreement(false)} />

          {error && <p className="mt-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger" role="alert">{error}</p>}

          <button type="button" onClick={() => void submit()} disabled={busy || !age21 || !terms} className="btn-primary mt-4 w-full !min-h-[52px] text-base disabled:opacity-50">
            {busy ? <Spinner /> : <ShieldCheck size={19} />} {busy ? 'Saving…' : 'Accept and enter'}
          </button>
          <button
            type="button"
            onClick={() => { void logout(); }}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-muted hover:bg-page"
          >
            <LogOut size={16} /> Log out
          </button>
          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted">
            <FileText size={13} className="mt-0.5 shrink-0" />
            We save your acceptance time on your account. You must accept before you use the app.
          </p>
        </div>
      </div>
    </div>
  );
}
