import type { AppRole, Role } from '../../shared/types';

export interface AppMeta {
  role: AppRole;
  name: string;
  shortName: string;
  manifest: string;
  appleTitle: string;
  themeColor: string;
  tagline: string;
  icon: string;
  entry: string;
}

export const APPS: Record<AppRole, AppMeta> = {
  customer: {
    role: 'customer',
    name: 'Rapid Mandhu — Drinks at your door',
    shortName: 'Rapid Mandhu',
    manifest: '/manifest-customer.webmanifest',
    appleTitle: 'Rapid Mandhu',
    themeColor: '#5B2A86',
    tagline: 'Order from nearby wine shops and track your delivery.',
    icon: '/icons/icon-192.png',
    entry: '/customer',
  },
  shop: {
    role: 'shop',
    name: 'Rapid Mandhu Partner — Wine shop app',
    shortName: 'Rapid Mandhu Partner',
    manifest: '/manifest-shop.webmanifest',
    appleTitle: 'Rapid Mandhu Partner',
    themeColor: '#0F766E',
    tagline: 'Manage orders, stock and your shop profile.',
    icon: '/icons/shop-192.png',
    entry: '/shop/login',
  },
  rider: {
    role: 'rider',
    name: 'Rapid Mandhu Driver — Delivery app',
    shortName: 'Rapid Mandhu Driver',
    manifest: '/manifest-driver.webmanifest',
    appleTitle: 'Rapid Mandhu Driver',
    themeColor: '#1D4ED8',
    tagline: 'Go online, claim deliveries and track your earnings.',
    icon: '/icons/rider-192.png',
    entry: '/rider/login',
  },
};

export function roleForPath(pathname: string, userRole?: Role | null): AppRole {
  if (pathname.startsWith('/shop')) return 'shop';
  if (pathname.startsWith('/rider')) return 'rider';
  if (userRole === 'shop' || userRole === 'rider') return userRole;
  return 'customer';
}

export function setAppManifest(role: AppRole) {
  if (typeof document === 'undefined') return;
  const meta = APPS[role];
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (link && !link.getAttribute('href')?.endsWith(meta.manifest)) {
    link.setAttribute('href', meta.manifest);
  }
  const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) appleTitle.setAttribute('content', meta.appleTitle);
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (theme) theme.setAttribute('content', meta.themeColor);
  const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (touch) {
    touch.setAttribute('href', role === 'shop' ? '/icons/shop-180.png' : role === 'rider' ? '/icons/rider-180.png' : '/icons/apple-touch-icon.png');
  }
}

let deferredPrompt: any = null;
const listeners = new Set<() => void>();

export function initPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
  });
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

export function onInstallChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function canPromptInstall(): boolean {
  return Boolean(deferredPrompt);
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  try {
    deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
    return result?.outcome === 'accepted';
  } catch {
    return false;
  }
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
