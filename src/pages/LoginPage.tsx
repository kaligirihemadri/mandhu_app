import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bike, Eye, EyeOff, LockKeyhole, MailCheck, MapPinned, MonitorSmartphone, ShieldCheck, Smartphone,
  Store, UserRound, ArrowRight, Sparkles,
} from 'lucide-react';
import type { Role } from '../../shared/types';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_HOME } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { Logo } from '../components/Logo';
import { BottleArt } from '../components/BottleArt';
import { InstallBanner } from '../components/InstallBanner';
import { Spinner } from '../components/ui';

const ROLE_ICON = { customer: UserRound, shop: Store, rider: Bike, admin: ShieldCheck } as const;
type SignupRole = 'customer' | 'shop' | 'rider';
const SIGNUP_ROLES = [
  { id: 'customer', label: 'Customer', icon: UserRound, note: 'Order drinks and track your delivery' },
  { id: 'shop', label: 'Wine shop', icon: Store, note: 'Sell bottles and manage your shop' },
  { id: 'rider', label: 'Delivery rider', icon: Bike, note: 'Pick up orders and deliver them' },
] as const;

function HeroPanel() {
  return (
    <div
      className="relative hidden min-h-dvh flex-col justify-between overflow-hidden p-12 lg:flex xl:p-16"
      style={{ background: 'linear-gradient(150deg, #34164f 0%, #5b2a86 52%, #7c3fbd 100%)' }}
    >
      <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
      <div className="absolute -bottom-24 -left-20 h-96 w-96 rounded-full bg-accent/25 blur-3xl" />
      <div className="relative"><Logo light /></div>

      <div className="relative max-w-[560px]">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/75 backdrop-blur">
          <Sparkles size={13} /> Customer · Shop · Rider
        </span>
        <h1 className="mt-5 font-display text-[46px] font-extrabold leading-[1.03] text-balance text-white xl:text-[56px]">
          One link.<br />Three panels.<br /><span className="text-[#ffb18f]">Zero app store.</span>
        </h1>
        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/70">
          Open it on your phone for a full app feel. Open it on a laptop for a full desktop workspace. The same order moves live between customer, shop and rider.
        </p>

        <div className="mt-7 grid grid-cols-2 gap-3 text-sm">
          {[
            { icon: Smartphone, text: 'Add to Home screen, launch full screen' },
            { icon: MonitorSmartphone, text: 'Real desktop layout on laptop' },
            { icon: MapPinned, text: 'Live rider map, ETA and last seen' },
            { icon: ShieldCheck, text: 'Server decides price, stock and code' },
          ].map((x) => (
            <div key={x.text} className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.07] px-3.5 py-3 backdrop-blur-sm">
              <x.icon size={18} className="mt-0.5 shrink-0 text-[#ffb18f]" />
              <span className="text-[12px] font-semibold leading-snug text-white/80">{x.text}</span>
            </div>
          ))}
        </div>

        <div className="relative mt-8 h-[250px] w-full max-w-[560px]" aria-hidden="true">
          {/* Desktop mock */}
          <div className="absolute right-0 top-0 w-[430px] rotate-[2deg] rounded-[22px] border border-white/25 bg-white p-3 text-ink shadow-2xl xl:w-[470px]">
            <div className="flex gap-2.5">
              <div className="flex w-11 flex-col items-center gap-2 rounded-xl bg-brand-soft py-2.5">
                <span className="h-6 w-6 rounded-lg bg-brand" />
                <span className="h-1.5 w-5 rounded-full bg-brand/50" />
                <span className="h-1.5 w-5 rounded-full bg-brand/20" />
                <span className="h-1.5 w-5 rounded-full bg-brand/20" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="block h-2 w-16 rounded-full bg-ink/75" />
                    <span className="mt-1.5 block h-1.5 w-24 rounded-full bg-ink/15" />
                  </div>
                  <span className="rounded-full bg-success-soft px-2 py-1 text-[8px] font-extrabold uppercase tracking-wide text-success">● Live order</span>
                </div>
                <div className="mt-2.5 flex h-16 items-center justify-between rounded-xl px-3 text-white" style={{ background: 'linear-gradient(120deg,#5b2a86,#8b4fd1)' }}>
                  <div>
                    <span className="block h-1.5 w-12 rounded-full bg-white/45" />
                    <span className="mt-2 block h-2.5 w-28 rounded-full bg-white/90" />
                    <span className="mt-2 block h-1.5 w-20 rounded-full bg-white/40" />
                  </div>
                  <BottleArt category="whisky" label="Royal Stag" className="h-14 w-9 -rotate-6" />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['whisky', 'beer', 'wine'] as const).map((c) => (
                    <div key={c} className="rounded-xl bg-page p-2">
                      <div className="mx-auto h-14 w-9 rounded-lg bg-white p-1"><BottleArt category={c} label={c} className="h-full w-full" /></div>
                      <span className="mt-1.5 block h-1.5 w-10 rounded-full bg-ink/60" />
                      <span className="mt-1 block h-1.5 w-7 rounded-full bg-ink/15" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="hidden w-[92px] rounded-xl border border-line p-2 xl:block">
                <span className="block h-1.5 w-10 rounded-full bg-ink/60" />
                <span className="mt-2 block h-8 rounded-lg bg-brand-soft" />
                <span className="mt-1.5 block h-8 rounded-lg bg-page" />
                <span className="mt-2 block h-6 rounded-lg bg-accent" />
              </div>
            </div>
          </div>
          {/* Phone mock */}
          <div className="absolute bottom-0 left-0 w-[194px] -rotate-[5deg] rounded-[28px] border-[5px] border-[#1d1528] bg-white p-2 text-ink shadow-2xl">
            <div className="mx-auto mb-1.5 h-1 w-10 rounded-full bg-ink/20" />
            <div className="rounded-2xl px-2.5 py-2.5 text-white" style={{ background: 'linear-gradient(135deg,#5b2a86,#8b4fd1)' }}>
              <span className="block h-1.5 w-12 rounded-full bg-white/40" />
              <span className="mt-1.5 block h-2.5 w-28 rounded-full bg-white/90" />
              <span className="mt-1.5 block h-1.5 w-20 rounded-full bg-white/40" />
            </div>
            <div className="mt-2 flex gap-1.5">
              {[0, 1, 2, 3].map((i) => <span key={i} className={`h-6 flex-1 rounded-lg ${i === 0 ? 'bg-brand-soft' : 'bg-page'}`} />)}
            </div>
            <div className="mt-2 flex h-14 items-center gap-2 rounded-xl bg-[#e7f3ea] p-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[11px]">🛵</span>
              <div className="flex-1">
                <span className="block h-1.5 w-16 rounded-full bg-ink/60" />
                <span className="mt-1.5 block h-1.5 w-10 rounded-full bg-ink/20" />
              </div>
              <span className="rounded-md bg-white px-1.5 py-1 text-[8px] font-extrabold text-brand">8 min</span>
            </div>
            <div className="mt-2 flex items-center justify-around rounded-xl bg-page py-2">
              {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-3 w-3 rounded-full ${i === 0 ? 'bg-brand' : 'bg-ink/15'}`} />)}
            </div>
          </div>
        </div>
      </div>

      <p className="relative max-w-md text-[11px] leading-relaxed text-white/45">
        Student demo project. Fake shops, test users, no real money. Online alcohol sale needs state Excise permission. 21+ only. Never drink and drive.
      </p>
    </div>
  );
}

export function LoginPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, loading, login, register, logout } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('');
  const [role, setRole] = useState<SignupRole | null>(null);
  const [shopName, setShopName] = useState('');
  const [licenceNo, setLicenceNo] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [dlNo, setDlNo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState<Role | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setRole(null);
    setError('');
  }, [mode]);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin') {
      setError('This account cannot use the app. Log in as a customer, wine shop or rider.');
      void logout();
      return;
    }
    navigate(ROLE_HOME[user.role], { replace: true });
  }, [user, navigate, logout]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(phone.trim(), password);
      } else {
        if (!role) {
          setError('Choose your category first.');
          setBusy(false);
          return;
        }
        const payload = {
          name: name.trim(), phone: phone.trim(), password, role,
          ...(role === 'customer' ? { dob } : {}),
          ...(role === 'shop' ? { shopName: shopName.trim(), licenceNo: licenceNo.trim(), area: area.trim(), address: address.trim() } : {}),
          ...(role === 'rider' ? { vehicleNo: vehicleNo.trim(), dlNo: dlNo.trim() } : {}),
        };
        const next = await register(payload);
        if (next.role === 'shop') show('Shop account created. Add inventory and open your shop right away.', 'success');
        else if (next.role === 'rider') show('Rider account created. Go online to start taking orders.', 'success');
        else show('Welcome to BottleRoute!', 'success');
      }
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const demoLogin = async (phoneNumber: string, demoRole: Role) => {
    setError('');
    setDemoBusy(demoRole);
    try {
      await login(phoneNumber, DEMO_PASSWORD);
    } catch (err: any) {
      setError(err?.message ?? 'Demo login failed. Please try again.');
      setDemoBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-page">
        <Spinner className="h-7 w-7 text-brand" />
      </div>
    );
  }

  const selectedRole = role ? SIGNUP_ROLES.find((r) => r.id === role) : null;
  const showForm = mode === 'login' || role !== null;

  return (
    <div className="min-h-dvh bg-page lg:grid lg:grid-cols-[1.05fr_0.95fr] lg:bg-white">
      <HeroPanel />

      <div className="flex min-h-dvh flex-col justify-center px-4 py-5 sm:px-8 lg:px-12 lg:py-10 xl:px-20">
        {/* Mobile / tablet brand header */}
        <div
          className="-mx-4 -mt-5 mb-5 overflow-hidden rounded-b-[34px] px-5 pb-7 pt-7 text-white sm:-mx-8 lg:hidden"
          style={{ background: 'linear-gradient(145deg, #34164f 0%, #5b2a86 55%, #7c3fbd 100%)' }}
        >
          <div className="flex items-center justify-between">
            <Logo light />
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white/75">21+ only · Demo</span>
          </div>
          <h1 className="mt-5 font-display text-[32px] font-extrabold leading-[1.08] text-balance">
            Drinks at your door.<br /><span className="text-[#ffb18f]">In minutes.</span>
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/70">
            Pick a wine shop, add a bottle, pay at the door and follow your rider live.
          </p>
        </div>

        <div className="mx-auto w-full max-w-[440px]">
          <div className="card p-5 sm:p-6 lg:p-8">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-page p-1">
              <Link to="/login" className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition ${mode === 'login' ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
                Log in
              </Link>
              <Link to="/register" className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition ${mode === 'register' ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
                Create account
              </Link>
            </div>

            <h2 className="mt-5 font-display text-[26px] font-extrabold leading-tight">
              {mode === 'login' ? 'Welcome back' : role ? 'Create your account' : 'Choose your category'}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {mode === 'login'
                ? 'Log in with your phone number. Customer, wine shop and rider use this same link.'
                : role
                  ? 'Fill in your details below and create your account.'
                  : 'First pick how you want to use BottleRoute. Then the registration form opens.'}
            </p>

            {mode === 'register' && !role && (
              <div className="stagger mt-5 space-y-2.5">
                {SIGNUP_ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => { setRole(r.id); setError(''); }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-4 text-left transition hover:border-brand/40 hover:bg-brand-soft/40 active:scale-[0.99]"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><r.icon size={22} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-base font-extrabold">{r.label}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">{r.note}</span>
                    </span>
                    <ArrowRight size={17} className="shrink-0 text-muted" />
                  </button>
                ))}
              </div>
            )}

            {mode === 'register' && role && (
              <button
                type="button"
                onClick={() => { setRole(null); setError(''); }}
                className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-brand/20 bg-brand-soft/60 px-3.5 py-2.5 text-left text-xs font-bold text-brand"
              >
                <span>Category: {selectedRole?.label}</span>
                <span className="underline underline-offset-2">Change</span>
              </button>
            )}

            {showForm && (
            <form onSubmit={submit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="label" htmlFor="reg-name">Full name</label>
                  <input id="reg-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" autoComplete="name" maxLength={60} required />
                </div>
              )}

              <div>
                <label className="label" htmlFor="auth-phone">Mobile number</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-muted">+91</span>
                  <input
                    id="auth-phone" className="input !pl-14" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    inputMode="numeric" autoComplete="tel" placeholder="10-digit mobile number" required
                  />
                </div>
              </div>

              <div>
                <label className="label" htmlFor="auth-password">Password</label>
                <div className="relative">
                  <input
                    id="auth-password" className="input !pr-12" type={showPassword ? 'text' : 'password'} value={password}
                    onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'login' ? 'Your password' : 'At least 6 characters'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 6 : undefined} required
                  />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-page" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {mode === 'register' && role === 'customer' && (
                <div>
                  <label className="label" htmlFor="reg-dob">Date of birth</label>
                  <input id="reg-dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} autoComplete="bday" required />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">You must be at least 21. Your date of birth cannot be changed later. ID is checked at the door.</p>
                </div>
              )}

              {mode === 'register' && role === 'shop' && (
                <div className="space-y-3 rounded-2xl border border-line bg-page/60 p-3.5">
                  <div>
                    <label className="label" htmlFor="reg-shop">Wine shop name</label>
                    <input id="reg-shop" className="input" value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="e.g. Madhapur Wine Cellar" maxLength={80} required />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="reg-licence">Excise licence no.</label>
                      <input id="reg-licence" className="input" value={licenceNo} onChange={(e) => setLicenceNo(e.target.value)} placeholder="TS-EXC-2026-0000" maxLength={40} required />
                    </div>
                    <div>
                      <label className="label" htmlFor="reg-area">Area</label>
                      <input id="reg-area" className="input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Madhapur" maxLength={60} required />
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-shop-address">Shop address (optional)</label>
                    <input id="reg-shop-address" className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, landmark, Hyderabad" maxLength={180} />
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted">Demo: use a fake licence number. Do not upload real licence documents.</p>
                </div>
              )}

              {mode === 'register' && role === 'rider' && (
                <div className="grid gap-3 rounded-2xl border border-line bg-page/60 p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="reg-vehicle">Vehicle number</label>
                    <input id="reg-vehicle" className="input uppercase" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="TS09 AB 1234" maxLength={24} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-dl">Driving licence no.</label>
                    <input id="reg-dl" className="input uppercase" value={dlNo} onChange={(e) => setDlNo(e.target.value)} placeholder="DL-TS-2026-00000" maxLength={40} required />
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted sm:col-span-2">Demo: use fake details. Never enter Aadhaar numbers or real documents.</p>
                </div>
              )}

              {error && (
                <div className="fade-enter rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-danger" role="alert">
                  {error}
                </div>
              )}

              <button type="submit" disabled={busy || demoBusy !== null} className="btn-primary w-full !min-h-[52px] text-base">
                {busy ? <Spinner /> : mode === 'login' ? <LockKeyhole size={18} /> : <ArrowRight size={18} />}
                {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create my account'}
              </button>
            </form>
            )}

            {mode === 'login' && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-line" />
                  <span className="text-[11px] font-bold uppercase tracking-wide text-muted">or try a demo account</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const Icon = ROLE_ICON[acc.role];
                    const active = demoBusy === acc.role;
                    return (
                      <button
                        key={acc.role}
                        type="button"
                        disabled={demoBusy !== null || busy}
                        onClick={() => demoLogin(acc.phone, acc.role)}
                        className="flex flex-col items-start gap-1.5 rounded-2xl border border-line bg-white p-2.5 text-left transition hover:border-brand/40 hover:bg-brand-soft/40 active:scale-[0.98] disabled:opacity-60"
                      >
                        <span className="flex w-full items-center justify-between">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
                            {active ? <Spinner className="h-4 w-4" /> : <Icon size={17} />}
                          </span>
                          <ArrowRight size={14} className="text-muted" />
                        </span>
                        <span className="block text-[11.5px] font-extrabold leading-tight">{acc.label}</span>
                        <span className="block text-[10px] leading-snug text-muted">{acc.note}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
                  <MailCheck size={13} className="mt-0.5 shrink-0" /> One tap logs you in with the test password <code className="rounded bg-page px-1 font-bold">demo1234</code>. No OTP is needed in this demo.
                </p>
              </>
            )}

            {mode === 'register' && (
              <p className="mt-4 text-center text-xs leading-relaxed text-muted">
                Already have an account? <Link to="/login" className="font-bold text-brand underline underline-offset-2">Log in</Link>
              </p>
            )}
          </div>

          <div className="mt-4">
            <InstallBanner onLogin />
          </div>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted lg:hidden">
            Demo project only. Fake shops, test users, no real money. 21+ only. Never drink and drive.
          </p>
          <p className="mt-5 hidden text-center text-[11px] leading-relaxed text-muted lg:block">
            By continuing you confirm you are 21+ and agree to show ID at the door. Demo data only.
          </p>
        </div>
      </div>
    </div>
  );
}
