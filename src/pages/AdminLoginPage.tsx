import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Logo } from '../components/Logo';
import { Spinner } from '../components/ui';

export function AdminLoginPage() {
  const { user, loading, login, logout } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && user?.role === 'admin') navigate('/admin', { replace: true });
  }, [user, loading, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!password) {
      setError('Enter your admin password.');
      return;
    }
    setBusy(true);
    try {
      const next = await login(phone.trim(), password);
      if (next.role !== 'admin') {
        await logout();
        setError('This account is not an admin account.');
        return;
      }
      navigate('/admin', { replace: true });
    } catch (err: any) {
      setError(err?.message ?? 'Could not log in. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-page">
        <Spinner className="h-7 w-7 text-brand" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-page">
      <header className="glass sticky top-0 z-20 border-b border-line">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link to="/admin/login" aria-label="Rapid Mandhu admin"><Logo compact /></Link>
          <Link to="/apps" className="btn-secondary !min-h-10 px-3 text-xs">Apps</Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-8 sm:py-14">
        <div className="card p-5 sm:p-7">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><ShieldCheck size={18} /></span>
            <h1 className="font-display text-[25px] font-extrabold leading-tight">Admin login</h1>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Only for Rapid Mandhu staff. Use the admin mobile number and password.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <div>
              <label className="label" htmlFor="admin-phone">Mobile number</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-muted">+91</span>
                <input
                  id="admin-phone" className="input !pl-14" value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  inputMode="numeric" autoComplete="username" placeholder="10-digit mobile number" required
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="admin-password">Password</label>
              <div className="relative">
                <input
                  id="admin-password" className="input !pr-12" type={showPassword ? 'text' : 'password'} value={password}
                  onChange={(e) => setPassword(e.target.value)} placeholder="Admin password"
                  autoComplete="current-password" required
                />
                <button
                  type="button" onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-page"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="fade-enter rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-danger" role="alert">
                {error}
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full !min-h-[52px] text-base">
              {busy ? <Spinner /> : <LockKeyhole size={18} />}
              {busy ? 'Please wait…' : 'Log in to admin'}
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-line pt-4 text-xs">
            <Link to="/customer" className="inline-flex items-center font-bold text-brand underline underline-offset-2">Customer app <ArrowRight size={13} /></Link>
            <Link to="/shop/login" className="font-bold text-brand underline underline-offset-2">Wine shop app</Link>
            <Link to="/rider/login" className="font-bold text-brand underline underline-offset-2">Driver app</Link>
          </div>
        </div>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">Admin accounts are created from the server settings. Contact the owner if you cannot log in.</p>
      </main>
    </div>
  );
}
