export type Role = 'customer' | 'shop' | 'rider' | 'admin';

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PACKED'
  | 'RIDER_ASSIGNED'
  | 'PICKED_UP'
  | 'ARRIVED'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'DELIVERY_FAILED'
  | 'RETURNED';

export const ACTIVE_STATUSES: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PACKED',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'ARRIVED',
];

export type Category =
  | 'whisky'
  | 'rum'
  | 'vodka'
  | 'brandy'
  | 'gin'
  | 'wine'
  | 'beer';

export interface CategoryInfo {
  id: Category;
  label: string;
  color: string;
  from: string;
  to: string;
}

export const CATEGORIES: CategoryInfo[] = [
  { id: 'whisky', label: 'Whisky', color: '#B45309', from: '#F6C177', to: '#92400E' },
  { id: 'rum', label: 'Rum', color: '#9A3412', from: '#F59E0B', to: '#7C2D12' },
  { id: 'vodka', label: 'Vodka', color: '#0369A1', from: '#BAE6FD', to: '#0C4A6E' },
  { id: 'brandy', label: 'Brandy', color: '#B45309', from: '#FCD34D', to: '#B45309' },
  { id: 'gin', label: 'Gin', color: '#0F766E', from: '#99F6E4', to: '#115E59' },
  { id: 'wine', label: 'Wine', color: '#9F1239', from: '#FDA4AF', to: '#881337' },
  { id: 'beer', label: 'Beer', color: '#A16207', from: '#FDE68A', to: '#A16207' },
];

export const categoryInfo = (id: string): CategoryInfo =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];

export interface User {
  id: string;
  name: string;
  phone: string;
  role: Role;
  dob?: string | null;
  stateCode: string;
  status?: 'PENDING' | 'APPROVED' | 'BLOCKED' | null;
  shopName?: string | null;
  email?: string | null;
  picture?: string | null;
  termsAccepted: boolean;
}

export interface StateRules {
  stateCode: string;
  stateName: string;
  minAge: number;
  deliveryEnabled: boolean;
  openTime: string;
  closeTime: string;
  maxSpirit: number;
  maxBeer: number;
  dryDays: string[];
}

export interface Product {
  id: string;
  shopId: string;
  shopName?: string;
  brandId: string;
  brandName: string;
  category: Category;
  sizeMl: number;
  mrp: number;
  price: number;
  stock: number;
  isActive: boolean;
}

export interface Shop {
  id: string;
  ownerId?: string;
  name: string;
  area: string;
  address: string;
  licenceNo?: string;
  phone?: string;
  photoUrl?: string | null;
  licencePhotoUrl?: string | null;
  rating: number;
  prepMins: number;
  isOpen: boolean;
  status?: 'PENDING' | 'APPROVED' | 'BLOCKED';
  lat: number;
  lng: number;
  color: string;
  distanceKm: number;
  etaMins: number;
  products: Product[];
}

export interface Address {
  id: string;
  label: string;
  line: string;
  landmark: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface CartItem {
  productId: string;
  brandName: string;
  category: Category;
  sizeMl: number;
  mrp: number;
  price: number;
  stock: number;
  qty: number;
  shopId: string;
  shopName: string;
}

export interface OrderItem {
  productId: string;
  brandName: string;
  category: Category;
  sizeMl: number;
  qty: number;
  unitPrice: number;
}

export interface OrderRider {
  id: string;
  name: string;
  phone: string;
  vehicleNo: string;
  lat?: number | null;
  lng?: number | null;
  lastSeen?: number | null;
  isOnline?: boolean;
}

export interface OrderShop {
  id: string;
  name: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
}

export interface Order {
  id: string;
  status: OrderStatus;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  shopId: string;
  shopName: string;
  shopArea: string;
  shopLat: number;
  shopLng: number;
  shopPhone?: string;
  riderId?: string | null;
  dropText: string;
  dropLandmark: string;
  dropLat: number;
  dropLng: number;
  dropPhone: string;
  itemsTotal: number;
  deliveryFee: number;
  platformFee: number;
  total: number;
  payMethod: 'CASH' | 'UPI';
  paid: boolean;
  createdAt: number;
  acceptedAt?: number | null;
  packedAt?: number | null;
  assignedAt?: number | null;
  pickedAt?: number | null;
  arrivedAt?: number | null;
  deliveredAt?: number | null;
  rejectReason?: string | null;
  cancelReason?: string | null;
  failReason?: string | null;
  items: OrderItem[];
  code?: string | null;
  codeLocked?: boolean;
  attemptsLeft?: number;
  rider?: OrderRider | null;
  shop?: OrderShop;
  respondBy?: number | null;
  distanceKm?: number;
  etaMins?: number | null;
  cashCollected?: number;
  settled?: boolean;
}

export interface HomeData {
  user: User;
  rules: StateRules;
  shops: Shop[];
  addresses: Address[];
  activeOrders: Order[];
  defaultCoords: { lat: number; lng: number };
}

export interface ShopOverview {
  pending?: boolean;
  pendingStatus?: 'PENDING' | 'BLOCKED';
  shop: {
    id: string;
    name: string;
    area: string;
    address: string;
    licenceNo: string;
    phone?: string | null;
    photoUrl?: string | null;
    licencePhotoUrl?: string | null;
    isOpen: boolean;
    status: 'PENDING' | 'APPROVED' | 'BLOCKED';
    lat: number;
    lng: number;
    rating: number;
    prepMins: number;
  } | null;
  orders: Order[];
  products: Product[];
  brands: { id: string; name: string; category: Category; approved: boolean }[];
  stats: {
    todayOrders: number;
    todaySales: number;
    todayShare: number;
    pendingSettlement: number;
    lowStock: number;
    pendingCount: number;
    preparingCount: number;
  };
  serverNow: number;
}

export interface RiderAvailableOrder {
  id: string;
  shopId: string;
  shopName: string;
  shopArea: string;
  shopLat: number;
  shopLng: number;
  dropArea: string;
  itemsCount: number;
  fee: number;
  total: number;
  payMethod: 'CASH' | 'UPI';
  packedAt: number;
  distanceToShopKm: number;
  dropDistanceKm: number;
}

export interface RiderOverview {
  pending?: boolean;
  pendingStatus?: 'PENDING' | 'BLOCKED';
  rider: {
    id: string;
    name: string;
    phone: string;
    vehicleNo: string;
    vehicleType?: string | null;
    photoUrl?: string | null;
    dlPhotoUrl?: string | null;
    isOnline: boolean;
    status: 'PENDING' | 'APPROVED' | 'BLOCKED';
    lat: number | null;
    lng: number | null;
    lastSeen: number | null;
  } | null;
  available: RiderAvailableOrder[];
  activeOrders: Order[];
  completedToday: Order[];
  earnings: {
    todayDeliveries: number;
    todayFees: number;
    cashCollected: number;
    upiCollected: number;
    shopDue: number;
    platformDue: number;
    weekFees: number;
  };
  serverNow: number;
}

export interface AdminOverview {
  stats: {
    totalOrders: number;
    deliveredOrders: number;
    gmv: number;
    activeOrders: number;
    pendingShops: number;
    pendingRiders: number;
    pendingBrands: number;
    customers: number;
  };
  shops: (Shop & { ownerName: string; ownerPhone: string })[];
  riders: {
    userId: string;
    name: string;
    phone: string;
    vehicleNo: string;
    dlNo: string;
    photoUrl?: string | null;
    dlPhotoUrl?: string | null;
    isOnline: boolean;
    status: 'PENDING' | 'APPROVED' | 'BLOCKED';
    lat: number | null;
    lng: number | null;
    lastSeen: number | null;
    deliveries: number;
  }[];
  brands: { id: string; name: string; category: Category; approved: boolean }[];
  users: { id: string; name: string; phone: string; role: Role; blocked: boolean; createdAt: number }[];
  orders: Order[];
  reports: { id: string; orderId: string; category: string; note: string; createdAt: number; customerName: string; status: string }[];
  rules: StateRules;
  serverNow: number;
}

export interface AuthResponse {
  user: User;
}

export interface ApiErrorBody {
  error: string;
  message?: string;
  attemptsLeft?: number;
  orderId?: string;
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Order placed',
  ACCEPTED: 'Shop accepted',
  PACKED: 'Packed and ready',
  RIDER_ASSIGNED: 'Rider assigned',
  PICKED_UP: 'On the way',
  ARRIVED: 'Rider at your door',
  DELIVERED: 'Delivered',
  REJECTED: 'Rejected by shop',
  CANCELLED: 'Cancelled',
  DELIVERY_FAILED: 'Delivery failed',
  RETURNED: 'Returned to shop',
};

export const STATUS_HINTS: Record<OrderStatus, string> = {
  PLACED: 'Waiting for the shop to confirm your order.',
  ACCEPTED: 'The shop accepted your order and reserved your bottles.',
  PACKED: 'Your order is packed. Finding a nearby rider.',
  RIDER_ASSIGNED: 'A rider is on the way to the shop.',
  PICKED_UP: 'Your rider picked up the order and is heading to you.',
  ARRIVED: 'Keep your ID, payment and delivery code ready.',
  DELIVERED: 'Delivered. Thank you for ordering.',
  REJECTED: 'The shop could not take this order. Stock is released.',
  CANCELLED: 'You cancelled this order before the shop accepted it.',
  DELIVERY_FAILED: 'Delivery could not be completed at the door.',
  RETURNED: 'The bottles are back at the shop and stock is restored.',
};

export const PAY_METHOD_LABELS: Record<'CASH' | 'UPI', string> = {
  CASH: 'Cash at door',
  UPI: 'UPI at door',
};

export const money = (value: number): string =>
  `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;

export const ROLE_HOME: Record<Role, string> = {
  customer: '/',
  shop: '/shop',
  rider: '/rider',
  admin: '/admin',
};

export const TERMS_VERSION = 'v1';

/* The app is a concept demo only. Order placement is switched off. */
export const DEMO_ONLY_NOTICE = 'Demo only. Alcohol is harmful to health. This app does not sell or deliver alcohol.';
export const ORDERS_DISABLED_MESSAGE =
  'Orders are disabled. This app is only a concept project (demo). It does not sell or deliver alcohol. Alcohol is harmful to health. Selling alcohol without a valid licence is illegal.';

export interface AuthConfig {
  googleClientId: string;
  googleConfigured: boolean;
  uploadsConfigured: boolean;
  upiId: string;
  demoSeeded: boolean;
  termsVersion: string;
}

export interface GoogleStartResponse {
  user?: User;
  needsProfile?: boolean;
  pendingToken?: string;
  profile?: { name: string; email: string; picture?: string | null };
}

export type AppRole = 'customer' | 'shop' | 'rider';

export const LOGIN_PATH: Record<Role, string> = {
  customer: '/customer',
  shop: '/shop/login',
  rider: '/rider/login',
  admin: '/admin/login',
};

export const DEMO_PASSWORD = 'demo1234';

export const DEMO_ACCOUNTS = [
  { role: 'customer' as Role, label: 'Customer', name: 'Arjun Rao', phone: '9000000001', note: 'Order, pay, track' },
  { role: 'shop' as Role, label: 'Wine shop', name: 'Madhapur Wine Cellar', phone: '9000000002', note: 'Accept and pack' },
  { role: 'rider' as Role, label: 'Delivery rider', name: 'Suresh Kumar', phone: '9000000004', note: 'Pick up and deliver' },
];
