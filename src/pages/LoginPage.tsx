import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Bike, Download, FileText, MapPin, ScrollText, ShieldCheck, Smartphone, Sparkles,
  Store, UserRound,
} from 'lucide-react';
import type { AppRole, Role } from '../../shared/types';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_HOME } from '../../shared/types';
import { useAuth, type GoogleCompletePayload } from '../lib/auth';
import { useAuthConfig } from '../lib/config';
import { useToast } from '../lib/toast';
import { Logo } from '../components/Logo';
import { InstallBanner } from '../components/InstallBanner';
import { GoogleButton } from '../components/GoogleButton';
import { ConsentTick } from '../components/AgreementGate';
import { UserAgreementModal } from '../components/UserAgreement';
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
    heading: 'Drinks at your door, in minutes.',
    sub: 'Order from a nearby wine shop, pay at the door and track your rider.',
    bullets: [
      { icon: UserRound, text: 'Log in with Google in seconds' },
      { icon: MapPin, text: 'Track your rider on the map' },
      { icon: ShieldCheck, text: '21+ only. Show ID at the door' },
      { icon: Smartphone, text: 'Install the app on your phone' },
    ],
  },
  shop: {
    label: 'Wine shop app',
    badge: 'Wine shop · Partner app',
    heading: 'Manage your shop from your phone.',
    sub: 'Add your licence, shop address, location and photos. Update stock and accept orders.',
    bullets: [
      { icon: UserRound, text: 'Log in with Google as a partner' },
      { icon: MapPin, text: 'Shop address and map location' },
      { icon: FileText, text: 'Licence number and photos' },
      { icon: Store, text: 'Stock and order queue' },
    ],
  },
  rider: {
    label: 'Driver app',
    badge: 'Delivery partner · Driver app',
    heading: 'Deliver orders. Earn money.',
    sub: 'Sign up with Google, add your vehicle and driving licence. Go online and pick up packed orders near you.',
    bullets: [
      { icon: UserRound, text: 'Log in with Google and add your details' },
      { icon: FileText, text: 'Vehicle number, DL and photos' },
      { icon: ShieldCheck, text: 'Check ID and payment at delivery' },
      { icon: Smartphone, text: 'Install the app on your phone' },
    ],
  },
};

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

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
          <Download size={16} /> Get all three apps
        </Link>
      </div>

      <p className="relative max-w-md text-[11px] leading-relaxed text-white/45">
        21+ only. Show ID at the door. Never drink and drive.
      </p>
    </div>
  );
}

function TermsTicks({
  acceptedTerms, ageConfirmed, onTerms, onAge,
}: {
  acceptedTerms: boolean; ageConfirmed: boolean; onTerms: () => void; onAge: () => void;
}) {
  const [showAgreement, setShowAgreement] = useState(false);
  return (
    <>
      <div className="space-y-2 rounded-2xl border border-line bg-page/50 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-muted">
            <FileText size={14} className="text-brand" /> User agreement
          </p>
          <button
            type="button"
            onClick={() => setShowAgreement(true)}
            className="inline-flex items-center gap-1 text-xs font-bold text-brand underline underline-offset-2"
          >
            <ScrollText size={13} /> Read agreement
          </button>
        </div>
        <ConsentTick checked={ageConfirmed} onClick={onAge}>I am <strong>21 years or older</strong> and will show a valid government ID at the door.</ConsentTick>
        <ConsentTick checked={acceptedTerms} onClick={onTerms}>I accept the <strong>User Agreement</strong>, Terms &amp; Rules and Privacy Policy.</ConsentTick>
        <p className="text-[11px] leading-relaxed text-muted">
          No sale to minors. Never drink and drive. Do not share your delivery code before the ID check and payment.
        </p>
      </div>
      <UserAgreementModal open={showAgreement} onClose={() => setShowAgreement(false)} />
    </>
  );
}

export function LoginPage({ mode, appRole }: { mode: 'login' | 'register'; appRole: AppRole }) {
  const { user, loading, login, startGoogle, completeGoogle } = useAuth();
  const { config, loading: configLoading } = useAuthConfig();
  const { show } = useToast();
  const navigate = useNavigate();

  const content = ROLE_CONTENT[appRole];
  const paths = APP_ENTRY[appRole];
  const RoleIcon = ROLE_ICON[appRole];

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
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
  const [dlPhoto, setDlPhoto] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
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
    // Each app has its own role account. A user signed in to another app can sign in here with Google.
    if (user.role === 'admin') { navigate('/admin', { replace: true }); return; }
    if (user.role === appRole) navigate(ROLE_HOME[user.role], { replace: true });
  }, [user, navigate, appRole]);

  const handleGoogleCredential = useCallback(async (credential: string) => {
    setError('');
    setBusy(true);
    try {
      const res = await startGoogle(credential, appRole);
      if (res.user) {
        show(`Welcome back, ${res.user.name}.`, 'success');
        return;
      }
      if (res.needsProfile && res.pendingToken && res.profile) {
        setPending({ token: res.pendingToken, profile: res.profile });
        setName(res.profile.name);
        setError('');
        show('Google verified. Add your mobile number and details.', 'info');
      }
    } catch (err: any) {
      setError(err?.message ?? 'Google login failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [startGoogle, show, appRole]);

  const handleGoogleError = useCallback((message: string) => setError(message), []);

  const onboarding = Boolean(pending);
  const demo = DEMO_ACCOUNTS.find((a) => a.role === appRole);
  const googleLabel = mode === 'register' ? 'Sign up with Google' : 'Continue with Google';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!onboarding || !pending) return;

    if (!acceptedTerms || !ageConfirmed) {
      setError('Tick the 21+ age box and accept the User Agreement before you continue.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (appRole === 'customer' && !dob) {
      setError('Select your date of birth.');
      return;
    }
    if (appRole === 'shop') {
      if (!coords) { setError('Allow location access so we can save your shop location.'); return; }
      if (!shopPhoto || !licencePhoto) { setError('Upload both a real shop photo and your excise licence photo.'); return; }
    }
    if (appRole === 'rider') {
      if (!vehicleNo.trim() || !dlNo.trim()) { setError('Enter your vehicle number and driving licence number.'); return; }
      if (!riderPhoto) { setError('Upload a clear photo of yourself.'); return; }
      if (!dlPhoto) { setError('Upload a photo of your driving licence.'); return; }
    }

    setBusy(true);
    try {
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
        ...(appRole === 'rider'
          ? { vehicleType, vehicleNo: vehicleNo.trim().toUpperCase(), dlNo: dlNo.trim().toUpperCase(), photoUrl: riderPhoto, dlPhotoUrl: dlPhoto }
          : {}),
      };
      const next = await completeGoogle(payload);
      if (next.role === 'shop' && next.status === 'PENDING') show('Shop account created. Waiting for admin approval.', 'success');
      else if (next.role === 'rider' && next.status === 'PENDING') show('Driver account created. Waiting for admin approval.', 'success');
      else show('Logged in.', 'success');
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
    : mode === 'register'
      ? appRole === 'shop' ? 'Register your wine shop' : appRole === 'rider' ? 'Create your driver account' : 'Create your customer account'
      : `${content.label} login`;

  const subheading = onboarding
    ? 'Google is verified. Add your mobile number and the remaining details to continue.'
    : mode === 'register'
      ? appRole === 'shop'
        ? 'Sign up with Google, then add your shop address, licence and photos.'
        : appRole === 'rider'
          ? 'Sign up with Google, then add your vehicle, driving licence and photos.'
          : 'Sign up with Google, then add your mobile number and date of birth.'
      : 'Continue with Google to log in or create your account. Returning users go straight in.';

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
          <div className="mb-3 flex justify-end">
            <InstallBanner onLogin appRole={appRole} />
          </div>

          <div className="card p-5 sm:p-6 lg:p-8">
            {!onboarding && (
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-page p-1">
                <Link to={paths.login} className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition ${mode === 'login' ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
                  Log in
                </Link>
                <Link to={paths.register} className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition ${mode === 'register' ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
                  Create account
                </Link>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><RoleIcon size={18} /></span>
              <h2 className="font-display text-[25px] font-extrabold leading-tight">{heading}</h2>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{subheading}</p>

            {/* Continue with Google for customer, shop and rider */}
            {!onboarding && (
              <div className="mt-5">
                {config.googleConfigured ? (
                  <GoogleButton
                    clientId={config.googleClientId}
                    onCredential={handleGoogleCredential}
                    onError={handleGoogleError}
                    disabled={busy || demoBusy !== null}
                    label={googleLabel}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={busy || demoBusy !== null}
                    onClick={() => setError('Google login is not available right now. Try again later.')}
                    className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink shadow-sm transition hover:bg-page active:scale-[0.99] disabled:opacity-60"
                  >
                    <GoogleMark /> {googleLabel}
                  </button>
                )}
                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-muted">
                  First time? We ask your role details, documents and agreement after Google verifies your email. Returning users log in directly.
                </p>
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

            {onboarding && pending && (
              <form onSubmit={submit} className="mt-4 space-y-4">
                <div>
                  <label className="label" htmlFor="reg-name">Full name</label>
                  <input id="reg-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" autoComplete="name" maxLength={60} required />
                </div>

                <div>
                  <label className="label" htmlFor="auth-phone">Mobile number (mandatory)</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-muted">+91</span>
                    <input
                      id="auth-phone" className="input !pl-14" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      inputMode="numeric" autoComplete="tel" placeholder="10-digit mobile number" required
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">We use this number for delivery updates and account recovery. No OTP is needed.</p>
                </div>

                {appRole === 'customer' && (
                  <div>
                    <label className="label" htmlFor="reg-dob">Date of birth</label>
                    <input id="reg-dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} autoComplete="bday" required />
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted">You must be 21 or older. ID is checked at the door.</p>
                  </div>
                )}

                {appRole === 'shop' && (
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
                      pendingToken={pending.token}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <ImageUpload
                      label="Real shop photo"
                      hint="Show your shop board and entrance. This photo appears on your shop card for customers."
                      kind="shop"
                      value={shopPhoto}
                      onChange={setShopPhoto}
                      pendingToken={pending.token}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <p className="text-[11px] leading-relaxed text-muted">Upload clear photos. Do not upload Aadhaar or other private IDs.</p>
                  </div>
                )}

                {appRole === 'rider' && (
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
                      label="Driving licence photo"
                      hint="Take a clear photo of your driving licence. The number must match the DL number above."
                      kind="dl"
                      value={dlPhoto}
                      onChange={setDlPhoto}
                      pendingToken={pending.token}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <ImageUpload
                      label="Your photo"
                      hint="A clear face photo. Use the front camera or pick one from the gallery. Shops and customers use it to find you."
                      kind="rider"
                      value={riderPhoto}
                      onChange={setRiderPhoto}
                      pendingToken={pending.token}
                      uploadsConfigured={config.uploadsConfigured}
                      capture="user"
                      gallery
                    />
                    <p className="text-[11px] leading-relaxed text-muted">Upload clear photos. Never upload Aadhaar or other private IDs.</p>
                  </div>
                )}

                <TermsTicks
                  acceptedTerms={acceptedTerms}
                  ageConfirmed={ageConfirmed}
                  onTerms={() => { setAcceptedTerms((v) => !v); setError(''); }}
                  onAge={() => { setAgeConfirmed((v) => !v); setError(''); }}
                />

                {error && (
                  <div className="fade-enter rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-danger" role="alert">
                    {error}
                  </div>
                )}

                <button type="submit" disabled={busy || demoBusy !== null} className="btn-primary w-full !min-h-[52px] text-base">
                  {busy ? <Spinner /> : <ArrowRight size={18} />}
                  {busy ? 'Please wait…' : 'Continue'}
                </button>
              </form>
            )}

            {!onboarding && error && (
              <div className="fade-enter mt-4 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-danger" role="alert">
                {error}
              </div>
            )}

            {!onboarding && demo && config.demoSeeded && (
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
                  <ShieldCheck size={13} className="mt-0.5 shrink-0" /> Demo login works only when DEMO_SEED=1 is set on the server.
                </p>
              </>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-line pt-4 text-xs">
              {!onboarding && <Link to={paths.register} className="font-bold text-brand underline underline-offset-2">Create {appRole} account</Link>}
              {appRole !== 'customer' && <a href={appRole === 'shop' ? '/customer' : '/shop/login'} className="font-bold text-brand underline underline-offset-2">Open {appRole === 'shop' ? 'customer' : 'shop'} app</a>}
              {appRole !== 'rider' && <a href="/rider/login" className="font-bold text-brand underline underline-offset-2">Open driver app</a>}
              <a href="/apps" className="inline-flex items-center gap-1 font-bold text-muted hover:text-brand"><Download size={13} /> Get all apps</a>
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
            21+ only. Show ID at the door. Never drink and drive.
          </p>
        </div>
      </div>
    </div>
  );
}
