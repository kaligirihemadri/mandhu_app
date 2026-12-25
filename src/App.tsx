import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import type { Role } from '../shared/types';
import { LOGIN_PATH, ROLE_HOME } from '../shared/types';
import { useAuth } from './lib/auth';
import { useOnline } from './lib/hooks';
import { roleForPath, setAppManifest } from './lib/pwa';
import { AgeGate } from './components/AgeGate';
import { AgreementGate } from './components/AgreementGate';
import { CartSheet } from './components/CartSheet';
import { FullScreenLoader } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { AppsPage } from './pages/AppsPage';
import { HomePage } from './pages/Home';
import { StorePage } from './pages/Store';
import { SearchPage } from './pages/Search';
import { CartPage } from './pages/Cart';
import { OrdersPage } from './pages/Orders';
import { TrackPage } from './pages/Track';
import { ProfilePage } from './pages/Profile';
import { ShopPanel } from './pages/ShopPanel';
import { RiderPanel } from './pages/RiderPanel';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminPanel } from './pages/AdminPanel';

function Protected({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) {
    const target = roles && roles.length === 1 ? LOGIN_PATH[roles[0]] : '/customer';
    return <Navigate to={target} replace state={{ from: location.pathname + location.search }} />;
  }
  if (roles && !roles.includes(user.role)) {
    // Send the user to that app's login so they can add this role with Google.
    const target = roles.length === 1 ? LOGIN_PATH[roles[0]] : ROLE_HOME[user.role];
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
}

function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[90] flex justify-center px-4">
      <span className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-bold text-white shadow-lg">
        <WifiOff size={14} /> You are offline. Reconnecting…
      </span>
    </div>
  );
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, search]);
  return null;
}

/** Customer, shop and driver each get their own installable app manifest and icon. */
function AppManifestSync() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  useEffect(() => {
    setAppManifest(roleForPath(pathname, user?.role));
  }, [pathname, user?.role]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <AppManifestSync />
      <AgeGate />
      <AgreementGate />
      <OfflineBanner />
      <Routes>
        <Route path="/customer" element={<LoginPage mode="login" appRole="customer" />} />
        <Route path="/customer/register" element={<LoginPage mode="register" appRole="customer" />} />
        <Route path="/shop/login" element={<LoginPage mode="login" appRole="shop" />} />
        <Route path="/shop/register" element={<LoginPage mode="register" appRole="shop" />} />
        <Route path="/rider/login" element={<LoginPage mode="login" appRole="rider" />} />
        <Route path="/rider/register" element={<LoginPage mode="register" appRole="rider" />} />
        <Route path="/login" element={<Navigate to="/customer" replace />} />
        <Route path="/register" element={<Navigate to="/customer/register" replace />} />
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<Protected roles={['admin']}><AdminPanel /></Protected>} />

        <Route path="/" element={<Protected roles={['customer']}><HomePage /></Protected>} />
        <Route path="/store/:id" element={<Protected roles={['customer']}><StorePage /></Protected>} />
        <Route path="/search" element={<Protected roles={['customer']}><SearchPage /></Protected>} />
        <Route path="/cart" element={<Protected roles={['customer']}><CartPage /></Protected>} />
        <Route path="/orders" element={<Protected roles={['customer']}><OrdersPage /></Protected>} />
        <Route path="/track/:id" element={<Protected roles={['customer']}><TrackPage /></Protected>} />

        <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
        <Route path="/shop" element={<Protected roles={['shop']}><ShopPanel /></Protected>} />
        <Route path="/rider" element={<Protected roles={['rider']}><RiderPanel /></Protected>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <CartSheet />
    </>
  );
}
