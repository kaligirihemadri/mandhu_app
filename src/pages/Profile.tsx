import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Bike, Info, LocateFixed, LogOut, MapPin, Plus, ShieldCheck, Store, Trash2, UserRound,
} from 'lucide-react';
import type { Address, HomeData, ShopOverview } from '../../shared/types';
import { money, ROLE_HOME } from '../../shared/types';
import { DEFAULT_CENTER } from '../../shared/geo';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { formatDay, initials, roleLabel } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { useAuthConfig } from '../lib/config';
import { InstallBanner } from '../components/InstallBanner';
import { ImageUpload } from '../components/ImageUpload';
import { LocationPicker, type GeoPoint } from '../components/LocationPicker';
import { Spinner } from '../components/ui';

export function ProfilePage() {
  const { user, logout, refresh } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loadingAddr, setLoadingAddr] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [label, setLabel] = useState('Home');
  const [line, setLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState({ ...DEFAULT_CENTER });
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { config } = useAuthConfig();
  const [shopInfo, setShopInfo] = useState<ShopOverview['shop']>(null);
  const [shopLoading, setShopLoading] = useState(false);
  const [shopNameInput, setShopNameInput] = useState('');
  const [shopAreaInput, setShopAreaInput] = useState('');
  const [shopAddressInput, setShopAddressInput] = useState('');
  const [shopCoords, setShopCoords] = useState<GeoPoint | null>(null);
  const [shopPhotoInput, setShopPhotoInput] = useState('');
  const [licencePhotoInput, setLicencePhotoInput] = useState('');
  const [shopSaving, setShopSaving] = useState(false);

  const loadAddresses = useCallback(async () => {
    if (!user || user.role !== 'customer') return;
    setLoadingAddr(true);
    try {
      const data = await api<HomeData>('/api/home');
      setAddresses(data.addresses);
    } catch { /* keep the old list */ } finally {
      setLoadingAddr(false);
    }
  }, [user]);

  useEffect(() => { void loadAddresses(); }, [loadAddresses]);

  const loadShop = useCallback(async () => {
    if (!user || user.role !== 'shop') return;
    setShopLoading(true);
    try {
      const res = await api<ShopOverview>('/api/shop/overview');
      setShopInfo(res.shop);
      if (res.shop) {
        setShopNameInput(res.shop.name);
        setShopAreaInput(res.shop.area);
        setShopAddressInput(res.shop.address);
        setShopCoords({ lat: res.shop.lat, lng: res.shop.lng });
        setShopPhotoInput(res.shop.photoUrl ?? '');
        setLicencePhotoInput(res.shop.licencePhotoUrl ?? '');
      }
    } catch { /* keep the old values */ } finally {
      setShopLoading(false);
    }
  }, [user]);

  useEffect(() => { void loadShop(); }, [loadShop]);

  if (!user) return null;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;

  const saveShop = async () => {
    if (shopNameInput.trim().length < 3) { show('Enter the wine shop name.', 'warning'); return; }
    if (shopAreaInput.trim().length < 2) { show('Enter the shop area.', 'warning'); return; }
    if (shopAddressInput.trim().length < 6) { show('Enter the full shop address.', 'warning'); return; }
    if (!shopCoords) { show('Update the shop location first.', 'warning'); return; }
    if (!shopPhotoInput || !licencePhotoInput) { show('Upload both the shop photo and licence photo.', 'warning'); return; }
    setShopSaving(true);
    try {
      const res = await api<{ ok: boolean; status?: string }>('/api/shop/profile', {
        method: 'PATCH',
        body: {
          name: shopNameInput.trim(),
          area: shopAreaInput.trim(),
          address: shopAddressInput.trim(),
          lat: shopCoords.lat,
          lng: shopCoords.lng,
          photoUrl: shopPhotoInput,
          licencePhotoUrl: licencePhotoInput,
        },
      });
      show(res.status === 'PENDING' ? 'Shop details saved. Waiting for admin approval.' : 'Shop profile saved.', 'success');
      await refresh();
      await loadShop();
    } catch (e: any) {
      show(e?.message ?? 'Could not save the shop profile.', 'error');
    } finally {
      setShopSaving(false);
    }
  };

  const RoleIcon = user.role === 'shop' ? Store : user.role === 'rider' ? Bike : UserRound;

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      show('Location is not supported here. Using the default area.', 'warning');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setLocating(false);
        show('Map pin set to this device.', 'success');
      },
      () => {
        setLocating(false);
        show('Could not get location. Using a default location near Hitech City.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
    );
  };

  const saveAddress = async () => {
    if (line.trim().length < 6) {
      show('Enter your house number and street.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const res = await api<{ addresses: Address[] }>('/api/addresses', {
        method: 'POST',
        body: { label: label.trim() || 'Home', line: line.trim(), landmark: landmark.trim(), lat: coords.lat, lng: coords.lng },
      });
      setAddresses(res.addresses);
      window.dispatchEvent(new Event('br-addresses-changed'));
      setShowForm(false);
      setLine('');
      setLandmark('');
      setLabel('Home');
      show('Address saved.', 'success');
    } catch (e: any) {
      show(e?.message ?? 'Could not save the address.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteAddress = async (a: Address) => {
    if (!window.confirm(`Delete the ${a.label} address?`)) return;
    setBusyId(a.id);
    try {
      const res = await api<{ addresses: Address[] }>(`/api/addresses/${a.id}`, { method: 'DELETE' });
      setAddresses(res.addresses);
      window.dispatchEvent(new Event('br-addresses-changed'));
      show('Address removed.', 'info');
    } catch (e: any) {
      show(e?.message ?? 'Could not delete the address.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppShell pageTitle="Profile" pageSubtitle="Account, addresses and app settings" bottomSpace="nav">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex justify-end">
          <InstallBanner onLogin />
        </div>

        <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
          <div className="space-y-4">
            {/* Identity card */}
            <div className="card overflow-hidden">
              <div className="relative px-5 pb-5 pt-6 text-white" style={{ background: 'linear-gradient(130deg, #3d1b5e 0%, #5b2a86 55%, #8447c8 100%)' }}>
                <span className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
                <div className="relative flex items-center gap-4">
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-white/15 font-display text-2xl font-extrabold backdrop-blur">
                    {initials(user.name)}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-2xl font-extrabold leading-tight">{user.name}</h2>
                    <p className="mt-0.5 text-sm text-white/70">+91 {user.phone}</p>
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
                      <RoleIcon size={13} /> {roleLabel(user.role)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="space-y-3 p-4 lg:p-5">
                {user.role === 'customer' && (
                  <div className="flex items-center justify-between rounded-2xl bg-page/70 px-3.5 py-3 text-sm">
                    <span className="text-muted">Date of birth</span>
                    <span className="font-bold">{user.dob ? formatDay(user.dob) : 'Not set'}</span>
                  </div>
                )}
                {(user.role === 'shop' || user.role === 'rider') && (
                  <div className="flex items-center justify-between rounded-2xl bg-page/70 px-3.5 py-3 text-sm">
                    <span className="text-muted">{user.role === 'shop' ? 'Shop' : 'Rider'} account status</span>
                    <span className={`badge ${user.status === 'APPROVED' ? 'bg-success-soft text-success' : user.status === 'BLOCKED' ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>
                      {user.status ?? 'PENDING'}
                    </span>
                  </div>
                )}
                {user.role === 'shop' && user.shopName && (
                  <div className="flex items-center justify-between rounded-2xl bg-page/70 px-3.5 py-3 text-sm">
                    <span className="text-muted">Shop name</span>
                    <span className="max-w-[60%] truncate text-right font-bold">{user.shopName}</span>
                  </div>
                )}
                {(user.role === 'shop' || user.role === 'rider') && user.status !== 'APPROVED' && (
                  <button onClick={() => void refresh()} className="btn-secondary w-full !min-h-11 text-sm">
                    Refresh status
                  </button>
                )}
                {user.role !== 'customer' && (
                  <button onClick={() => navigate(ROLE_HOME[user.role])} className="btn-primary w-full !min-h-11 text-sm">
                    Open my {user.role === 'shop' ? 'shop' : 'rider'} panel
                  </button>
                )}
                <p className="flex items-start gap-2 rounded-2xl bg-page/70 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-brand" />
                  Your role and account status are set by Rapid Mandhu. You cannot change them here.
                </p>
              </div>
            </div>

            {/* Addresses */}
            {user.role === 'customer' && (
              <div className="card p-4 lg:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold">Delivery addresses</h3>
                    <p className="text-xs text-muted">Used for delivery and the map pin.</p>
                  </div>
                  <button onClick={() => setShowForm((v) => !v)} className="btn-secondary !min-h-10 shrink-0 px-3 text-xs">
                    <Plus size={15} /> {showForm ? 'Close' : 'Add'}
                  </button>
                </div>

                {showForm && (
                  <div className="mb-4 space-y-3 rounded-2xl border border-line bg-page/60 p-3.5">
                    <div className="grid grid-cols-3 gap-2">
                      {['Home', 'Work', 'Other'].map((x) => (
                        <button key={x} type="button" onClick={() => setLabel(x)} className={`min-h-10 rounded-xl border text-xs font-bold ${label === x ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>{x}</button>
                      ))}
                    </div>
                    <div>
                      <label className="label" htmlFor="profile-address-line">House / street</label>
                      <input id="profile-address-line" className="input" value={line} onChange={(e) => setLine(e.target.value)} placeholder="Flat 402, Lakeview Residency, Hitech City Road" maxLength={180} />
                    </div>
                    <div>
                      <label className="label" htmlFor="profile-address-landmark">Landmark (optional)</label>
                      <input id="profile-address-landmark" className="input" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Near Metro Pillar A-12" maxLength={120} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={useMyLocation} disabled={locating} className="btn-secondary !min-h-11 px-3 text-xs">
                        {locating ? <Spinner className="h-4 w-4" /> : <LocateFixed size={15} />} Use my location
                      </button>
                      <button type="button" onClick={saveAddress} disabled={saving} className="btn-primary !min-h-11 flex-1 px-3 text-xs">
                        {saving ? <Spinner className="h-4 w-4" /> : null} Save address
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted">We save the map pin with this address. If location is off, we use the Hitech City area.</p>
                  </div>
                )}

                {loadingAddr && addresses.length === 0 ? (
                  <div className="space-y-2">
                    <div className="skeleton h-16 w-full" />
                    <div className="skeleton h-16 w-full" />
                  </div>
                ) : addresses.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                    No saved addresses yet. Add one above, or add it from the cart at checkout.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {addresses.map((a) => (
                      <div key={a.id} className="flex items-start gap-3 rounded-2xl border border-line p-3.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><MapPin size={18} /></span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 text-sm font-extrabold">
                            {a.label}
                            {a.isDefault && <span className="badge bg-brand-soft text-brand">Default</span>}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted">{a.line}{a.landmark ? `, ${a.landmark}` : ''}</p>
                        </div>
                        <button onClick={() => deleteAddress(a)} disabled={busyId === a.id} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-50" aria-label={`Delete ${a.label} address`}>
                          {busyId === a.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={17} />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {user.role === 'shop' && (
              <div className="card p-4 lg:p-5">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold"><Store size={19} className="text-brand" /> Shop profile &amp; photos</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">Add your shop name, address, location and photos. Customers see these on your shop card.</p>
                {shopLoading && !shopInfo ? (
                  <div className="mt-3 space-y-2"><div className="skeleton h-11 w-full" /><div className="skeleton h-11 w-full" /></div>
                ) : !shopInfo ? (
                  <p className="mt-3 rounded-2xl bg-page/70 px-3.5 py-3 text-xs text-muted">No shop is linked to this account yet.</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="label" htmlFor="profile-shop-name">Shop name</label>
                      <input id="profile-shop-name" className="input" value={shopNameInput} onChange={(e) => setShopNameInput(e.target.value)} maxLength={80} />
                    </div>
                    <div>
                      <label className="label" htmlFor="profile-shop-area">Area</label>
                      <input id="profile-shop-area" className="input" value={shopAreaInput} onChange={(e) => setShopAreaInput(e.target.value)} maxLength={60} />
                    </div>
                    <div>
                      <label className="label" htmlFor="profile-shop-address">Full shop address</label>
                      <textarea id="profile-shop-address" className="input min-h-[78px] py-2.5" value={shopAddressInput} onChange={(e) => setShopAddressInput(e.target.value)} maxLength={180} />
                    </div>
                    <LocationPicker value={shopCoords} onChange={setShopCoords}                       hint="Move the pin if your shop moved. We use it for distance and rider pickup." />
                    <ImageUpload
                      label="Real shop photo"
                      hint="Show your shop board and entrance."
                      kind="shop"
                      value={shopPhotoInput}
                      onChange={setShopPhotoInput}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <ImageUpload
                      label="Excise licence photo"
                      hint="A clear photo of your licence."
                      kind="licence"
                      value={licencePhotoInput}
                      onChange={setLicencePhotoInput}
                      uploadsConfigured={config.uploadsConfigured}
                    />
                    <button type="button" onClick={() => void saveShop()} disabled={shopSaving} className="btn-primary w-full !min-h-11 text-sm">
                      {shopSaving ? <Spinner className="h-4 w-4" /> : <Store size={16} />} Save shop profile
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="card p-4 lg:p-5">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold"><Info size={19} className="text-brand" /> About Rapid Mandhu</h3>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink/75">
                <li className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> Shops, licence numbers and orders are checked by Rapid Mandhu before delivery in your area.</li>
                <li className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> Pay cash or UPI at the door. Pay only after the rider checks your ID.</li>
                <li className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> Rider location updates only while the rider app is open and the screen stays on.</li>
                <li className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /> Never share your delivery code before the ID check and payment. Do not drink and drive.</li>
              </ul>
            </div>

            <div className="card p-4 lg:p-5">
              <h3 className="font-display text-lg font-bold">Pricing & settlement</h3>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-sm">
                <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Delivery fee</p><p className="font-display text-xl font-extrabold">{money(40)}</p></div>
                <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Platform fee</p><p className="font-display text-xl font-extrabold">{money(10)}</p></div>
                <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Shop commission</p><p className="font-display text-xl font-extrabold">10%</p></div>
                <div className="rounded-2xl bg-page/70 p-3"><p className="text-[11px] font-semibold text-muted">Rider keeps</p><p className="font-display text-xl font-extrabold">₹40</p></div>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">Shop share = 90% of item total. Platform gets the commission plus the ₹10 fee. Rider keeps the ₹40 delivery fee.</p>
            </div>

            <div className="card p-4 lg:p-5">
              <button onClick={handleLogout} className="btn-danger w-full">
                <LogOut size={18} /> Log out of {roleLabel(user.role)}
              </button>
              <p className="mt-2 text-center text-[11px] text-muted">Want another role? Log out and log in with a different account.</p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
