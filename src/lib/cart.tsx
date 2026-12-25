import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Address, CartItem, Product } from '../../shared/types';
import { useToast } from './toast';

const STORAGE_KEY = 'br_cart_v1';

interface CartState {
  items: CartItem[];
  shopId: string | null;
  shopName: string | null;
  count: number;
  subtotal: number;
  addItem: (product: Product, qty?: number) => boolean;
  setQty: (productId: string, qty: number) => void;
  removeItem: (productId: string) => void;
  clear: () => void;
  sheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  addresses: Address[];
  setAddresses: (list: Address[]) => void;
}

const CartContext = createContext<CartState | null>(null);

interface Persisted {
  items: CartItem[];
  shopId: string | null;
  shopName: string | null;
}

function loadCart(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { items: [], shopId: null, shopName: null };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.items)) throw new Error('bad cart');
    return {
      items: parsed.items.filter((i: CartItem) => i && typeof i.productId === 'string' && i.qty > 0),
      shopId: parsed.shopId ?? null,
      shopName: parsed.shopName ?? null,
    };
  } catch {
    return { items: [], shopId: null, shopName: null };
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const initial = useRef(loadCart());
  const [items, setItems] = useState<CartItem[]>(initial.current.items);
  const [shopId, setShopId] = useState<string | null>(initial.current.shopId);
  const [shopName, setShopName] = useState<string | null>(initial.current.shopName);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [addresses, setAddressesState] = useState<Address[]>([]);
  const { show } = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, shopId, shopName }));
    } catch { /* storage may be full or blocked */ }
  }, [items, shopId, shopName]);

  // Clear the cart when the user logs out so the next user on this device starts empty.
  useEffect(() => {
    const onLogout = () => {
      setItems([]);
      setShopId(null);
      setShopName(null);
      setSheetOpen(false);
    };
    window.addEventListener('br-logout', onLogout);
    return () => window.removeEventListener('br-logout', onLogout);
  }, []);

  // Keep multiple tabs of the same browser in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const next = loadCart();
      setItems(next.items);
      setShopId(next.shopId);
      setShopName(next.shopName);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addItem = useCallback((product: Product, qty = 1): boolean => {
    if (product.stock <= 0) {
      show('This bottle is sold out.', 'warning');
      return false;
    }
    if (shopId && shopId !== product.shopId && items.length > 0) {
      const ok = window.confirm(`Your cart has bottles from ${shopName}. One order can have only one shop. Start a new cart with ${product.shopName}?`);
      if (!ok) return false;
      setItems([{
        productId: product.id, brandName: product.brandName, category: product.category, sizeMl: product.sizeMl,
        mrp: product.mrp, price: product.price, stock: product.stock, qty: Math.min(qty, product.stock),
        shopId: product.shopId, shopName: product.shopName ?? 'Shop',
      }]);
      setShopId(product.shopId);
      setShopName(product.shopName ?? 'Shop');
      if (navigator.vibrate) navigator.vibrate(8);
      return true;
    }
    let limited = false;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = Math.min(existing.stock, existing.qty + qty);
        if (nextQty === existing.qty) limited = true;
        return prev.map((i) => i.productId === product.id ? { ...i, qty: nextQty, stock: product.stock, price: product.price, mrp: product.mrp } : i);
      }
      return [...prev, {
        productId: product.id, brandName: product.brandName, category: product.category, sizeMl: product.sizeMl,
        mrp: product.mrp, price: product.price, stock: product.stock, qty: Math.min(qty, product.stock),
        shopId: product.shopId, shopName: product.shopName ?? 'Shop',
      }];
    });
    if (limited) show('No more stock available for this bottle.', 'warning');
    if (shopId !== product.shopId) {
      setShopId(product.shopId);
      setShopName(product.shopName ?? 'Shop');
    }
    if (navigator.vibrate) navigator.vibrate(8);
    return true;
  }, [items.length, shopId, shopName, show]);

  const setQty = useCallback((productId: string, qty: number) => {
    setItems((prev) => prev.map((i) => {
      if (i.productId !== productId) return i;
      return { ...i, qty: Math.max(1, Math.min(i.stock, qty)) };
    }).filter((i) => i.qty > 0));
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.productId !== productId);
      if (next.length === 0) {
        setShopId(null);
        setShopName(null);
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setItems([]);
    setShopId(null);
    setShopName(null);
    setSheetOpen(false);
  }, []);

  const setAddresses = useCallback((list: Address[]) => setAddressesState(list), []);

  const count = useMemo(() => items.reduce((sum, i) => sum + i.qty, 0), [items]);
  const subtotal = useMemo(() => items.reduce((sum, i) => sum + i.qty * i.price, 0), [items]);

  const value = useMemo<CartState>(() => ({
    items, shopId, shopName, count, subtotal, addItem, setQty, removeItem, clear,
    sheetOpen, openSheet: () => setSheetOpen(true), closeSheet: () => setSheetOpen(false),
    addresses, setAddresses,
  }), [items, shopId, shopName, count, subtotal, addItem, setQty, removeItem, clear, sheetOpen, addresses, setAddresses]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
