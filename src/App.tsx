import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import type { Role } from '../shared/types';
import { ROLE_HOME } from '../shared/types';
import { useAuth } from './lib/auth';
import { useOnline } from './lib/hooks';
import { AgeGate } from './components/AgeGate';
import { CartSheet } from './components/CartSheet';
import { FullScreenLoader } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/Home';
import { StorePage } from './pages/Store';
import { SearchPage } from './pages/Search';
import { CartPage } from './pages/Cart';
import { OrdersPage } from './pages/Orders';
import { TrackPage } from './pages/Track';
import { ProfilePage } from './pages/Profile';
import { ShopPanel } from './pages/ShopPanel';
import { RiderPanel } from './pages/RiderPanel';

function Protected({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role]} replace />;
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

export default function App() {
  return (
    <>
      <ScrollToTop />
      <AgeGate />
      <OfflineBanner />
      <Routes>
        <Route path="/login" element={<LoginPage mode="login" />} />
        <Route path="/register" element={<LoginPage mode="register" />} />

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
