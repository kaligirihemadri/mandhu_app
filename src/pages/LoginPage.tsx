import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Bike, Eye, EyeOff, FileText, LockKeyhole, MailCheck, MapPin, ShieldCheck,
  Smartphone, Sparkles, Store, UserRound, Download,
} from 'lucide-react';
import type { AppRole, Role } from '../../shared/types';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_HOME } from '../../shared/types';
import { useAuth, type GoogleCompletePayload, type RegisterPayload } from '../lib/auth';
import { useAuthConfig } from '../lib/config';
import { useToast } from '../lib/toast';
import { Logo } from '../components/Logo';
import { InstallBanner } from '../components/InstallBanner';
import { GoogleButton } from '../components/GoogleButton';
import { ConsentTick } from '../components/AgreementGate';
import { ImageUpload } from '../components/ImageUpload';
import { LocationPicker, type GeoPoint } from '../components/LocationPicker';
import { Spinner } from '../components/ui';

const ROLE_ICON = { customer: UserRound, shop: Store, rider: Bike } as const;

const ROLE_CONTENT: Record<AppRole, {
  label: string;
  badge: string;
  heading: string;
  sub: string;
  bullets: { icon: typeof ShieldCheck; text: string }[];
}> = {
  customer: {
    label: 'Customer app',
    badge: 'Customer · 21+ only',
    heading: 'Drinks at your door. In minutes.',
    sub: 'Log in with Google and your mobile number. Pick a nearby wine shop, add a bottle, pay at the door and follow your rider live.',
    bullets: [
      { icon: UserRound, text: 'Google login + mandatory mobile number' },
      { icon: MapPin, text: 'Live rider map, ETA and last seen' },
      { icon: ShieldCheck, text: 'Age 21+, valid ID at the door' },
      { icon: Smartphone, text: 'Install the Customer app on your phone' },
    ],
  },
  shop: {
    label: 'Wine shop app',
    badge: 'Wine shop · Partner app',
    heading: 'Run your wine shop from one screen.',
    sub: 'Log in with Google. Add your licence number, live shop location, licence photo and real shop photo. Publish stock and accept orders.',
    bullets: [
      { icon: UserRound, text: 'Google login + mandatory mobile number' },
      { icon: MapPin, text: 'Shop address and live location access' },
      { icon: FileText, text: 'Licence number + licence photo + shop photo' },
      { icon: Store, text: 'Direct login, stock and order queue' },
    ],
  },
  rider: {
    label: 'Driver app',
    badge: 'Delivery partner · Driver app',
    heading: 'Drive. Deliver. Earn.',
    sub: 'A separate Rapido-style driver app. Register with your vehicle and driving licence, go online and claim packed orders near you.',
    bullets: [
      { icon: Bike, text: 'Vehicle type, vehicle number and driving licence' },
      { icon: MapPin, text: 'Live GPS and open-in-Maps navigation' },
      { icon: ShieldCheck, text: 'ID, payment and 4-digit code at the door' },
      { icon: Smartphone, text: 'Install the Driver app on your phone' },
    ],
  },
};

const APP_ENTRY: Record<AppRole, { login: string; register: string }> = {
  customer: { login: '/customer', register: '/customer/register' },
  shop: { login: '/shop/login', register: '/shop/register' },
  rider: { login: '/rider/login', register: '/rider/register' },
};

function HeroPanel({ appRole }: { appRole: AppRole }) {
  const content = ROLE_CONTENT[appRole];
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
          <Sparkles size={13} /> {content.badge}
        </span>
        <h1 className="mt-5 font-display text-[46px] font-extrabold leading-[1.03] text-balance text-white xl:text-[54px]">
          {content.heading}
        </h1>
        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/70">{content.sub}</p>

        <div className="mt-7 grid grid-cols-2 gap-3 text-sm">
          {content.bullets.map((x) => (
            <div key={x.text} className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.07] px-3.5 py-3 backdrop-blur-sm">
              <x.icon size={18} className="mt-0.5 shrink-0 text-[#ffb18f]" />
              <span className="text-[12px] font-semibold leading-snug text-white/80">{x.text}</span>
            </div>
          ))}
        </div>

        <Link to="/apps" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 text-sm font-bold text-white backdrop-blur transition hover:bg-white/15">
          <Download size={16} /> Get Customer, Shop &amp; Driver apps
        </Link>
      </div>

      <p className="relative max-w-md text-[11px] leading-relaxed text-white/45">
        Demo project. Fake shops, test users, no real money. Online alcohol sale needs state Excise permission. 21+ only. Never drink and drive.
      </p>
    </div>
  );
}

function TermsTicks({
  acceptedTerms, ageConfirmed, onTerms, onAge,
}: {
  acceptedTerms: boolean; ageConfirmed: boolean; onTerms: () => void; onAge: () => void;
}) {
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-page/50 p-3">
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-muted"><FileText size={14} className="text-brand" /> Agreements, rules and age limit</p>
      <ConsentTick checked={ageConfirmed} onClick={onAge}>I am <strong>21 years or older</strong> and will show a valid government ID at the door.</ConsentTick>
      <ConsentTick checked={acceptedTerms} onClick={onTerms}>I accept the <strong>Terms &amp; Rules</strong>, Privacy Policy and age limits.</ConsentTick>
      <p className="text-[11px] leading-relaxed text-muted">
        No sale to minors or intoxicated persons. Never drink and drive. Do not share your delivery code before ID and payment. Demo data only.
      </p>
    </div>
  );
}

export function LoginPage({ mode, appRole }: { mode: 'login' | 'register'; appRole: AppRole }) {
  const { user, loading, login, register, startGoogle, completeGoogle, logout } = useAuth();
  const { config, loading: configLoading } = useAuthConfig();
  const { show } = useToast();
  const navigate = useNavigate();

  const isRider = appRole === 'rider';
  const content = ROLE_CONTENT[appRole];
  const paths = APP_ENTRY[appRole];
  const RoleIcon = ROLE_ICON[appRole];

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('');
  const [shopName, setShopName] = useState('');
  const [licenceNo, setLicenceNo] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<GeoPoint | null>(null);
  const [shopPhoto, setShopPhoto] = useState('');
  const [licencePhoto, setLicencePhoto] = useState('');
  const [vehicleType, setVehicleType] = useState('Bike');
  const [vehicleNo, setVehicleNo] = useState('');
  const [dlNo, setDlNo] = useState('');
  const [riderPhoto, setRiderPhoto] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState<{ token: string; profile: { name: string; email: string; picture?: string | null } } | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState<Role | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setPending(null);
    setError('');
  }, [mode, appRole]);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin') {
      setError('This account cannot use the app. Log in as a customer, wine shop or driver.');
      void logout();
      return;
    }
    navigate(ROLE_HOME[user.role], { replace: true });
  }, [user, navigate, logout]);

  const handleGoogleCredential = useCallback(async (credential: string) => {
    setError('');
    setBusy(true);
    try {
      const res = await startGoogle(credential);
      if (res.user) {
        show(`Welcome back, ${res.user.name}.`, 'success');
        return;
      }
      if (res.needsProfile && res.pendingToken && res.profile) {
        setPending({ token: res.pendingToken, profile: res.profile });
        setName(res.profile.name);
        setError('');
        show('Google verified. Confirm your mobile number and details.', 'info');
      }
    } catch (err: any) {
      setError(err?.message ?? 'Google login failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [startGoogle, show]);

  const handleGoogleError = useCallback((message: string) => setError(message), []);

  const googleFlow = !isRider && config.googleConfigured;
  const onboarding = Boolean(pending);
  const effectiveMode: 'login' | 'register' = onboarding ? 'register' : mode;
  const showPasswordForm = effectiveMode === 'login' || isRider || !config.googleConfigured;
  const showName = effectiveMode === 'register';
  const showPhone = effectiveMode === 'login' || showPasswordForm || onboarding;
  const showSignupDetails = effectiveMode === 'register' && (showPasswordForm || onboarding);
  const demo = DEMO_ACCOUNTS.find((a) => a.role === appRole);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (effectiveMode === 'login') {
      setBusy(true);
      try {
        await login(phone.trim(), password);
      } catch (err: any) {
        setError(err?.message ?? 'Something went wrong. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!showPasswordForm && !onboarding) {
      setError('Use Continue with Google to create your account.');
      return;
    }
    if (!acceptedTerms || !ageConfirmed) {
      setError('Tick the 21+ age box and accept the Terms & Rules before you continue.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError('Enter a valid 10-digit mobile number. Mobile number is mandatory.');
      return;
    }
    if (appRole === 'shop') {
      if (!coords) { setError('Allow location access so we can save your shop location.'); return; }
      if (!shopPhoto || !licencePhoto) { setError('Upload both a real shop photo and your excise licence photo.'); return; }
    }
    if (appRole === 'rider' && !riderPhoto) {
      setError('Upload a clear photo of yourself.');
      return;
    }

    setBusy(true);
    try {
      if (onboarding && pending && (appRole === 'customer' || appRole === 'shop')) {
        const payload: GoogleCompletePayload = {
          pendingToken: pending.token,
          role: appRole,
          name: name.trim(),
          phone: phone.trim(),
          acceptedTerms,
          ageConfirmed,
          ...(appRole === 'customer' ? { dob } : {}),
          ...(appRole === 'shop'
            ? {
                shopName: shopName.trim(), licenceNo: licenceNo.trim(), area: area.trim(), address: address.trim(),
                lat: coords!.lat, lng: coords!.lng, photoUrl: shopPhoto, licencePhotoUrl: licencePhoto,
              }
            : {}),
        };
        await completeGoogle(payload);
        show('Account created with Google. Welcome to BottleRoute!', 'success');
      } else {
        const payload: RegisterPayload = {
          name: name.trim(),
          phone: phone.trim(),
          password,
          role: appRole,
          acceptedTerms,
          ageConfirmed,
          ...(appRole === 'customer' ? { dob } : {}),
          ...(appRole === 'shop'
            ? {
                shopName: shopName.trim(), licenceNo: licenceNo.trim(), area: area.trim(), address: address.trim(),
                lat: coords?.lat, lng: coords?.lng, photoUrl: shopPhoto, licencePhotoUrl: licencePhoto,
              }
            : {}),
          ...(appRole === 'rider'
            ? { vehicleType, vehicleNo: vehicleNo.trim().toUpperCase(), dlNo: dlNo.trim().toUpperCase(), photoUrl: riderPhoto }
            : {}),
        };
        const next = await register(payload);
        if (next.role === 'shop') show('Shop account created. Add stock and open your shop right away.', 'success');
        else if (next.role === 'rider') show('Driver account created. Go online to start taking orders.', 'success');
        else show('Welcome to BottleRoute!', 'success');
      }
    } catch (err: any) {
      if (err?.code === 'GOOGLE_SESSION_EXPIRED') setPending(null);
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

  if (loading || configLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-page">
        <Spinner className="h-7 w-7 text-brand" />
      </div>
    );
  }

  const heading = onboarding
    ? 'Finish your account'
    : effectiveMode === 'register'
      ? appRole === 'shop' ? 'Register your wine shop' : appRole === 'rider' ? 'Create your driver account' : 'Create your customer account'
      : `${content.label} login`;

  const subheading = onboarding
    ? 'Google is verified. Your mobile number is mandatory. Fill the remaining details to continue.'
    : effectiveMode === 'register'
      ? appRole === 'shop'
        ? 'Sign up with Google. Add shop address, live location, licence number, licence photo and a real shop photo.'
        : appRole === 'rider'
          ? 'Rapido-style driver sign-up. Add your vehicle, driving licence and photo.'
          : 'Sign up with Google and verify your mobile number. Then accept the age and rules to enter.'
      : appRole === 'rider'
        ? 'Log in with your mobile number and password. New driver? Create your account below.'
        : 'Use Google with your registered mobile number, or log in with phone number and password.';

  return (
    <div className="min-h-dvh bg-page lg:grid lg:grid-cols-[1.05fr_0.95fr] lg:bg-white">
      <HeroPanel appRole={appRole} />

      <div className="flex min-h-dvh flex-col justify-center px-4 py-5 sm:px-8 lg:px-12 lg:py-10 xl:px-20">
        <div
          className="mx-0 -mt-5 mb-5 overflow-hidden rounded-b-[34px] px-5 pb-7 pt-7 text-white sm:-mx-8 lg:hidden"
          style={{ background: 'linear-gradient(145deg, #34164f 0%, #5b2a86 55%, #7c3fbd 100%)' }}
        >
          <div className="flex items-center justify-between">
            <Logo light />
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white/75">{content.label}</span>
          </div>
          <h1 className="mt-5 font-display text-[30px] font-extrabold leading-[1.08] text-balance">{content.heading}</h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/70">{content.sub}</p>
        </div>

        <div className="mx-auto w-full max-w-[520px]">
          <div className="card p-5 sm:p-6 lg:p-8">
            {!onboarding && (
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-page p-1">
                <Link to={paths.login} className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition ${effectiveMode === 'login' ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
                  Log in
                </Link>
                <Link to={paths.register} className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition ${effectiveMode === 'register' ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
                  Create account
                </Link>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><RoleIcon size={18} /></span>
              <h2 className="font-display text-[25px] font-extrabold leading-tight">{heading}</h2>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{subheading}</p>

            {/* Google login for customer and shop */}
            {!isRider && config.googleConfigured && !onboarding && (
              <div className="mt-5">
                <GoogleButton clientId={config.googleClientId} onCredential={handleGoogleCredential} onError={handleGoogleError} disabled={busy || demoBusy !== null} label={effectiveMode === 'register' ? 'Sign up with Google' : 'Log in with Google'} />
                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-muted">
                  Google verifies your name and email. Your <strong>mobile number is mandatory</strong> on the next step.
                </p>
              </div>
            )}

            {!isRider && !config.googleConfigured && (
              <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-warn/20 bg-warn-soft px-4 py-3 text-xs font-semibold leading-relaxed text-warn">
                <ShieldCheck size={15} className="mt-0.5 shrink-0" />
                <span>Google login is not set up on the server yet. Add <strong>GOOGLE_CLIENT_ID</strong> to enable Google sign-in. Until then, use mobile number and password below.</span>
              </div>
            )}

            {onboarding && pending && (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-success/25 bg-success-soft/60 px-3.5 py-3">
                {pending.profile.picture
                  ? <img src={pending.profile.picture} alt="" className="h-10 w-10 rounded-full object-cover" />
                  : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand"><UserRound size={19} /></span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold">Google verified · {pending.profile.name}</p>
                  <p className="truncate text-[11px] text-muted">{pending.profile.email}</p>
                </div>
                <button type="button" onClick={() => { setPending(null); setError(''); }} className="shrink-0 text-xs font-bold text-brand underline underline-offset-2">Change</button>
              </div>
            )}

            {!isRider && config.googleConfigured && effectiveMode === 'login' && (
              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-line" />
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted">or use mobile and password</span>
                <span className="h-px flex-1 bg-line" />
              </div>
            )}

            {!isRider && config.googleConfigured && effectiveMode === 'register' && !onboarding && (
              <div className="mt-4 rounded-2xl border border-line bg-page/60 px-4 py-3 text-center text-xs leading-relaxed text-muted">
                New customer and shop accounts use Google. Already registered? <Link to={paths.login} className="font-bold text-brand underline underline-offset-2">Log in</Link>
              </div>
            )}

            {showPasswordForm || onboarding ? (
              <form onSubmit={submit} className={`${(!isRider && config.googleConfigured && effectiveMode === 'login') || onboarding ? 'mt-2' : 'mt-5'} space-y-4`}>
                {showName && (
                  <div>
                    <label className="label" htmlFor="reg-name">Full name</label>
                    <input id="reg-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" autoComplete="name" maxLength={60} required />
                  </div>
                )}

                {showPhone && (
                  <div>
                    <label className="label" htmlFor="auth-phone">Mobile number {onboarding ? '(mandatory)' : ''}</label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-muted">+91</span>
                      <input
                        id="auth-phone" className="input !pl-14" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        inputMode="numeric" autoComplete="tel" placeholder="10-digit mobile number" required
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted">Your mobile number is mandatory and is used for delivery updates and account recovery.</p>
                  </div>
                )}

                {(effectiveMode === 'login' || (effectiveMode === 'register' && !onboarding)) && (
                  <div>
                    <label className="label" htmlFor="auth-password">Password</label>
                    <div className="relative">
                      <input
                        id="auth-password" className="input !pr-12" type={showPassword ? 'text' : 'password'} value={password}
                        onChange={(e) => setPassword(e.target.value)} placeholder={effectiveMode === 'login' ? 'Your password' : 'At least 6 characters'}
                        autoComplete={effectiveMode === 'login' ? 'current-password' : 'new-password'} minLength={effectiveMode === 'register' ? 6 : undefined} required
                      />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-page" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                )}

                {showSignupDetails && appRole === 'customer' && (
                  <div>
                    <label className="label" htmlFor="reg-dob">Date of birth</label>
                    <input id="reg-dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} autoComplete="bday" required />
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted">You must be at least 21. Your date of birth cannot be changed later. ID is checked at the door.</p>
                  </div>
                )}

                {showSignupDetails && appRole === 'shop' && (
                  <div className="space-y-3 rounded-2xl border border-line bg-page/60 p-3.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-brand">Wine shop details</p>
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
                      <label className="label" htmlFor="reg-shop-address">Full shop address</label>
                      <textarea id="reg-shop-address" className="input min-h-[78px] py-2.5" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Plot no., street, landmark, city, PIN" maxLength={180} required />
                    </div>
                    <LocationPicker value={coords} onChange={setCoords} />
                    <ImageUpload
                      label="Excise licence photo"
                      hint="Take a clear photo of the licence. The number must match the licence number above."
                      kind="licence"
                      value={licencePhoto}
                      onChange={setLicencePhoto}
                      pendingToken={pending?.token}
                      signup={!pending}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <ImageUpload
                      label="Real shop photo"
                      hint="Show your shop board and entrance. This photo appears on your shop card for customers."
                      kind="shop"
                      value={shopPhoto}
                      onChange={setShopPhoto}
                      pendingToken={pending?.token}
                      signup={!pending}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <p className="text-[11px] leading-relaxed text-muted">Use real details in production. Demo: use fake licence details and do not upload real private documents.</p>
                  </div>
                )}

                {showSignupDetails && appRole === 'rider' && (
                  <div className="space-y-3 rounded-2xl border border-line bg-page/60 p-3.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-brand">Driver details</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="reg-vehicle-type">Vehicle type</label>
                        <select id="reg-vehicle-type" className="input" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} required>
                          {['Bike', 'Scooter', 'EV Scooter', 'Motorcycle'].map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor="reg-vehicle">Vehicle number</label>
                        <input id="reg-vehicle" className="input uppercase" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="TS09 AB 1234" maxLength={24} required />
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="reg-dl">Driving licence no.</label>
                      <input id="reg-dl" className="input uppercase" value={dlNo} onChange={(e) => setDlNo(e.target.value)} placeholder="DL-TS-2026-00000" maxLength={40} required />
                    </div>
                    <ImageUpload
                      label="Your photo"
                      hint="A clear face photo helps the shop and customer recognise you at pickup and delivery."
                      kind="rider"
                      value={riderPhoto}
                      onChange={setRiderPhoto}
                      signup
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <p className="text-[11px] leading-relaxed text-muted">Demo: use fake vehicle and licence details. Never enter Aadhaar numbers or real private documents.</p>
                  </div>
                )}

                {effectiveMode === 'register' && (
                  <TermsTicks
                    acceptedTerms={acceptedTerms}
                    ageConfirmed={ageConfirmed}
                    onTerms={() => { setAcceptedTerms((v) => !v); setError(''); }}
                    onAge={() => { setAgeConfirmed((v) => !v); setError(''); }}
                  />
                )}

                {error && (
                  <div className="fade-enter rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-danger" role="alert">
                    {error}
                  </div>
                )}

                <button type="submit" disabled={busy || demoBusy !== null} className="btn-primary w-full !min-h-[52px] text-base">
                  {busy ? <Spinner /> : effectiveMode === 'login' ? <LockKeyhole size={18} /> : <ArrowRight size={18} />}
                  {busy ? 'Please wait…' : effectiveMode === 'login' ? 'Log in' : onboarding ? 'Create account with Google' : appRole === 'rider' ? 'Create driver account' : appRole === 'shop' ? 'Create shop account' : 'Create customer account'}
                </button>
              </form>
            ) : null}

            {!(showPasswordForm || onboarding) && error && (
              <div className="fade-enter mt-4 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-danger" role="alert">
                {error}
              </div>
            )}

            {effectiveMode === 'login' && demo && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-line" />
                  <span className="text-[11px] font-bold uppercase tracking-wide text-muted">or quick demo login</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
                <button
                  type="button"
                  disabled={demoBusy !== null || busy}
                  onClick={() => demoLogin(demo.phone, demo.role)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-3.5 text-left transition hover:border-brand/40 hover:bg-brand-soft/40 active:scale-[0.99] disabled:opacity-60"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                    {demoBusy === demo.role ? <Spinner className="h-4 w-4" /> : <RoleIcon size={20} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold">{demo.name}</span>
                    <span className="block text-[11px] leading-snug text-muted">{demo.label} · {demo.note}</span>
                  </span>
                  <ArrowRight size={16} className="shrink-0 text-muted" />
                </button>
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
                  <MailCheck size={13} className="mt-0.5 shrink-0" /> Demo login uses the test password <code className="rounded bg-page px-1 font-bold">demo1234</code>. You still need to tick the 21+ and rules boxes before entering.
                </p>
              </>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-line pt-4 text-xs">
              {!isRider && <Link to={paths.register} className="font-bold text-brand underline underline-offset-2">Create {appRole} account</Link>}
              {appRole !== 'customer' && <Link to={appRole === 'shop' ? '/customer' : '/shop/login'} className="font-bold text-brand underline underline-offset-2">Open {appRole === 'shop' ? 'customer' : 'shop'} app</Link>}
              {appRole !== 'rider' && <Link to="/rider/login" className="font-bold text-brand underline underline-offset-2">Open driver app</Link>}
              <Link to="/apps" className="inline-flex items-center gap-1 font-bold text-muted hover:text-brand"><Download size={13} /> Get all apps</Link>
            </div>
          </div>

          <div className="mt-4">
            <InstallBanner onLogin appRole={appRole} />
          </div>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
            Demo project only. Fake shops, test users, no real money. 21+ only. Never drink and drive.
          </p>
        </div>
      </div>
    </div>
  );
}
