import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ClipboardList, Home, LogOut, Package, ReceiptText, Search,
  ShoppingBag, Store, User as UserIcon, Wallet, WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { useOnline } from '../lib/hooks';
import { initials, roleLabel } from '../lib/format';
import { Logo, BrandMark } from './Logo';

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  badge?: number;
  active: boolean;
}

function useNavItems(): NavItem[] {
  const { user } = useAuth();
  const { count } = useCart();
  const location = useLocation();
  const [params] = useSearchParams();
  const tab = params.get('tab');
  const path = location.pathname;
  if (!user) return [];

  if (user.role === 'shop') {
    return [
      { label: 'Orders', to: '/shop?tab=orders', icon: ClipboardList, active: path === '/shop' && (tab === 'orders' || !tab) },
      { label: 'Inventory', to: '/shop?tab=inventory', icon: Package, active: path === '/shop' && tab === 'inventory' },
      { label: 'Earnings', to: '/shop?tab=earnings', icon: Wallet, active: path === '/shop' && tab === 'earnings' },
      { label: 'Profile', to: '/profile', icon: UserIcon, active: path === '/profile' },
    ];
  }
  if (user.role === 'rider') {
    return [
      { label: 'Jobs', to: '/rider?tab=jobs', icon: Store, active: path === '/rider' && (tab === 'jobs' || !tab) },
      { label: 'Earnings', to: '/rider?tab=earnings', icon: Wallet, active: path === '/rider' && tab === 'earnings' },
      { label: 'Profile', to: '/profile', icon: UserIcon, active: path === '/profile' },
    ];
  }
  return [
    { label: 'Home', to: '/', icon: Home, active: path === '/' || path.startsWith('/store/') },
    { label: 'Search', to: '/search', icon: Search, active: path === '/search' },
    { label: 'Cart', to: '/cart', icon: ShoppingBag, badge: count, active: path === '/cart' },
    { label: 'Orders', to: '/orders', icon: ReceiptText, active: path === '/orders' || path.startsWith('/track/') },
    { label: 'Profile', to: '/profile', icon: UserIcon, active: path === '/profile' },
  ];
}

export function AppShell({
  children,
  pageTitle,
  pageSubtitle,
  mobileHeader,
  bottomSpace = 'nav',
}: {
  children: ReactNode;
  pageTitle: string;
  pageSubtitle?: string;
  mobileHeader?: ReactNode | false;
  bottomSpace?: 'nav' | 'cart';
}) {
  const { user, logout } = useAuth();
  const nav = useNavItems();
  const online = useOnline();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-page">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] flex-col border-r border-line bg-white lg:flex">
        <div className="px-6 pb-5 pt-6">
          <Logo to={user?.role === 'customer' ? '/' : `/`} />
        </div>
        {user && (
          <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl bg-brand-soft px-3.5 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user.name}</p>
              <p className="truncate text-[11px] font-semibold text-brand">{roleLabel(user.role)}</p>
            </div>
          </div>
        )}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main navigation">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex min-h-12 items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition ${
                item.active ? 'bg-brand text-white shadow-[0_10px_22px_-14px_rgba(91,42,134,0.9)]' : 'text-ink/70 hover:bg-page hover:text-ink'
              }`}
            >
              <item.icon size={20} strokeWidth={item.active ? 2.4 : 2} />
              <span className="flex-1">{item.label}</span>
              {!!item.badge && (
                <span className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-extrabold ${item.active ? 'bg-white text-brand' : 'bg-accent text-white'}`}>
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="space-y-3 p-4">
          <div className="rounded-2xl border border-line bg-page/70 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
            <strong className="text-ink">Demo mode.</strong> Test users, fake shops and no real payments. Never drink and drive.
          </div>
          {user && (
            <div className="flex items-center gap-2 rounded-2xl border border-line px-2 py-2">
              <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 hover:bg-page">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-extrabold text-white">
                  {initials(user.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{user.name}</span>
                  <span className="block truncate text-[11px] text-muted">{user.phone}</span>
                </span>
              </Link>
              <button onClick={handleLogout} className="icon-btn !h-10 !w-10 !border-0 hover:bg-danger-soft hover:text-danger" aria-label="Log out" title="Log out">
                <LogOut size={18} />
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="min-w-0 lg:pl-[268px]">
        {/* Desktop top bar */}
        <header className="glass sticky top-0 z-20 hidden h-[72px] items-center justify-between gap-4 border-b border-line px-8 lg:flex">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[22px] font-bold leading-tight">{pageTitle}</h1>
            {pageSubtitle && <p className="truncate text-[13px] text-muted">{pageSubtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {online ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-xs font-bold text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success animate-soft-pulse" /> Live updates on
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1.5 text-xs font-bold text-danger">
                <WifiOff size={13} /> Offline
              </span>
            )}
            {user && (
              <Link to="/profile" className="flex items-center gap-2.5 rounded-2xl border border-line bg-white py-1.5 pl-1.5 pr-3.5 transition hover:bg-page">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-xs font-extrabold text-white">{initials(user.name)}</span>
                <span className="text-left leading-tight">
                  <span className="block max-w-[140px] truncate text-[13px] font-bold">{user.name}</span>
                  <span className="block text-[11px] text-muted">{roleLabel(user.role)}</span>
                </span>
              </Link>
            )}
          </div>
        </header>

        {/* Mobile top bar */}
        {mobileHeader !== false && (
          <header className="glass sticky top-0 z-30 border-b border-line/70 lg:hidden">
            <div className="flex h-14 items-center justify-between gap-2 px-4">
              {mobileHeader ?? (
                <>
                  <Logo compact to="/" />
                  <div className="flex items-center gap-2">
                    {!online && (
                      <span className="badge bg-danger-soft text-danger"><WifiOff size={12} /> Offline</span>
                    )}
                    {user && (
                      <Link to="/profile" className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft text-xs font-extrabold text-brand" aria-label="Open profile">
                        {initials(user.name)}
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>
          </header>
        )}

        <main
          className={`mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-7 ${
            bottomSpace === 'cart'
              ? 'pb-[calc(178px+env(safe-area-inset-bottom))] lg:pb-10'
              : 'pb-[calc(104px+env(safe-area-inset-bottom))] lg:pb-10'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="glass fixed inset-x-0 bottom-0 z-40 border-t border-line lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Mobile navigation"
      >
        <div className="mx-auto grid h-[68px] max-w-xl items-stretch px-2" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${item.active ? 'text-brand' : 'text-muted'}`}
              aria-current={item.active ? 'page' : undefined}
            >
              <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition ${item.active ? 'bg-brand-soft' : ''}`}>
                <item.icon size={21} strokeWidth={item.active ? 2.5 : 2} />
                {!!item.badge && (
                  <span className="absolute -right-0.5 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-accent px-1 text-[10px] font-extrabold leading-none text-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </span>
              <span className="leading-none">{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function FullScreenLoader({ label = 'Loading BottleRoute…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-page">
      <BrandMark size={56} />
      <div className="flex items-center gap-2 text-sm font-semibold text-muted">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        {label}
      </div>
    </div>
  );
}
