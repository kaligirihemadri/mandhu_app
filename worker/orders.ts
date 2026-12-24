import type { Address, Order, OrderItem, OrderRider, OrderShop, OrderStatus, Product, StateRules } from '../shared/types';
import { haversineKm, travelMins } from '../shared/geo';

import type { SqlDb } from './sql';

type Env = { DB: SqlDb };

export const DELIVERY_FEE = 40;
export const PLATFORM_FEE = 10;
export const SHOP_COMMISSION = 0.1;
export const SHOP_RESPONSE_MS = 3 * 60 * 1000;
export const MAX_CODE_ATTEMPTS = 5;

export function istNow(): { day: string; minutes: number; iso: string } {
  return istAt(Date.now());
}

export function istAt(ms: number): { day: string; minutes: number; iso: string } {
  const d = new Date(ms + 330 * 60 * 1000);
  return {
    day: d.toISOString().slice(0, 10),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    iso: d.toISOString(),
  };
}

export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function inSaleWindow(nowMinutes: number, open: string, close: string): boolean {
  const start = timeToMinutes(open);
  const end = timeToMinutes(close);
  if (start === end) return true;
  if (start < end) return nowMinutes >= start && nowMinutes <= end;
  return nowMinutes >= start || nowMinutes <= end;
}

export function ageOnDay(dob: string, day: string): number {
  const [by, bm, bd] = dob.split('-').map(Number);
  const [ny, nm, nd] = day.split('-').map(Number);
  if (!by || !bm || !bd || !ny || !nm || !nd) return -1;
  let age = ny - by;
  if (nm < bm || (nm === bm && nd < bd)) age--;
  return age;
}

export async function readRules(env: Env, stateCode = 'AP'): Promise<StateRules> {
  const row = await env.DB.prepare('SELECT * FROM state_rules WHERE state_code = ?').bind(stateCode).first<any>();
  const dry = await env.DB.prepare('SELECT day FROM dry_days WHERE state_code = ? ORDER BY day').bind(stateCode).all<{ day: string }>();
  return {
    stateCode: row?.state_code ?? stateCode,
    stateName: row?.state_name ?? 'Andhra Pradesh / Telangana',
    minAge: row?.min_age ?? 21,
    deliveryEnabled: Boolean(row?.delivery_enabled ?? 1),
    openTime: row?.open_time ?? '00:00',
    closeTime: row?.close_time ?? '23:59',
    maxSpirit: row?.max_spirit ?? 3,
    maxBeer: row?.max_beer ?? 6,
    dryDays: (dry.results ?? []).map((d) => d.day),
  };
}

/** Releases stock and ledger shares through the trg_restock trigger. */
export async function expireStaleOrders(env: Env) {
  await env.DB.prepare(
    `UPDATE orders SET status = 'REJECTED', reject_reason = 'Shop did not respond within 3 minutes'
     WHERE status = 'PLACED' AND created_at < ?`,
  ).bind(Date.now() - SHOP_RESPONSE_MS).run();
}

export async function mapAddress(row: any): Promise<Address> {
  return {
    id: row.id,
    label: row.label,
    line: row.line,
    landmark: row.landmark ?? '',
    lat: Number(row.lat),
    lng: Number(row.lng),
    isDefault: Boolean(row.is_default),
  };
}

export function mapProduct(row: any): Product {
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: row.shop_name,
    brandId: row.brand_id,
    brandName: row.brand_name,
    category: row.category,
    sizeMl: Number(row.size_ml),
    mrp: Number(row.mrp),
    price: Number(row.price),
    stock: Number(row.stock),
    isActive: Boolean(row.is_active),
  };
}

export interface Viewer {
  id: string;
  role: string;
}

const ORDER_SELECT = `
  SELECT o.*, s.name AS shop_name, s.area AS shop_area, s.lat AS shop_lat, s.lng AS shop_lng,
         s.phone AS shop_phone, cu.name AS customer_name, cu.phone AS customer_phone
  FROM orders o
  JOIN shops s ON s.id = o.shop_id
  JOIN users cu ON cu.id = o.customer_id
`;

export async function loadOrders(env: Env, rows: any[], viewer: Viewer): Promise<Order[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const [itemRes, ledgerRes, codeRes] = await Promise.all([
    env.DB.prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders})`).bind(...ids).all<any>(),
    env.DB.prepare(`SELECT * FROM ledger WHERE order_id IN (${placeholders})`).bind(...ids).all<any>(),
    viewer.role === 'customer' || viewer.role === 'rider'
      ? env.DB.prepare(`SELECT order_id, code, attempts FROM delivery_codes WHERE order_id IN (${placeholders})`).bind(...ids).all<any>()
      : Promise.resolve({ results: [] as any[] }),
  ]);

  const itemsBy = new Map<string, OrderItem[]>();
  for (const it of itemRes.results ?? []) {
    const list = itemsBy.get(it.order_id) ?? [];
    list.push({
      productId: it.product_id,
      brandName: it.brand_name,
      category: it.category,
      sizeMl: Number(it.size_ml),
      qty: Number(it.qty),
      unitPrice: Number(it.unit_price),
    });
    itemsBy.set(it.order_id, list);
  }
  const ledgerBy = new Map<string, any>((ledgerRes.results ?? []).map((l: any) => [l.order_id, l]));
  const codeBy = new Map<string, any>((codeRes.results ?? []).map((c: any) => [c.order_id, c]));

  const riderIds = Array.from(new Set(rows.map((r) => r.rider_id).filter(Boolean))) as string[];
  const riderBy = new Map<string, OrderRider>();
  if (riderIds.length) {
    const rp = riderIds.map(() => '?').join(',');
    const rr = await env.DB.prepare(
      `SELECT u.id, u.name, u.phone, r.vehicle_no, r.lat, r.lng, r.last_seen, r.is_online
       FROM users u JOIN riders r ON r.user_id = u.id WHERE u.id IN (${rp})`,
    ).bind(...riderIds).all<any>();
    for (const r of rr.results ?? []) {
      riderBy.set(r.id, {
        id: r.id,
        name: r.name,
        phone: r.phone,
        vehicleNo: r.vehicle_no,
        lat: r.lat === null ? null : Number(r.lat),
        lng: r.lng === null ? null : Number(r.lng),
        lastSeen: r.last_seen === null ? null : Number(r.last_seen),
        isOnline: Boolean(r.is_online),
      });
    }
  }

  return rows.map((r) => {
    const ledger = ledgerBy.get(r.id);
    const codeRow = codeBy.get(r.id);
    const shop: OrderShop = {
      id: r.shop_id,
      name: r.shop_name,
      area: r.shop_area,
      address: '',
      lat: Number(r.shop_lat),
      lng: Number(r.shop_lng),
      phone: r.shop_phone ?? undefined,
    };
    const distanceKm = haversineKm(shop, { lat: Number(r.drop_lat), lng: Number(r.drop_lng) });
    const order: Order = {
      id: r.id,
      status: r.status as OrderStatus,
      customerId: r.customer_id,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      shopId: r.shop_id,
      shopName: r.shop_name,
      shopArea: r.shop_area,
      shopLat: Number(r.shop_lat),
      shopLng: Number(r.shop_lng),
      shopPhone: r.shop_phone ?? undefined,
      riderId: r.rider_id ?? null,
      dropText: r.drop_text,
      dropLandmark: r.drop_landmark ?? '',
      dropLat: Number(r.drop_lat),
      dropLng: Number(r.drop_lng),
      dropPhone: r.drop_phone,
      itemsTotal: Number(r.items_total),
      deliveryFee: Number(r.delivery_fee),
      platformFee: Number(r.platform_fee),
      total: Number(r.total),
      payMethod: r.pay_method,
      paid: Boolean(r.paid),
      createdAt: Number(r.created_at),
      acceptedAt: r.accepted_at ? Number(r.accepted_at) : null,
      packedAt: r.packed_at ? Number(r.packed_at) : null,
      assignedAt: r.assigned_at ? Number(r.assigned_at) : null,
      pickedAt: r.picked_at ? Number(r.picked_at) : null,
      arrivedAt: r.arrived_at ? Number(r.arrived_at) : null,
      deliveredAt: r.delivered_at ? Number(r.delivered_at) : null,
      rejectReason: r.reject_reason ?? null,
      cancelReason: r.cancel_reason ?? null,
      failReason: r.fail_reason ?? null,
      items: itemsBy.get(r.id) ?? [],
      rider: r.rider_id ? riderBy.get(r.rider_id) ?? null : null,
      shop,
      respondBy: r.status === 'PLACED' ? Number(r.created_at) + SHOP_RESPONSE_MS : null,
      distanceKm,
      etaMins: null,
      cashCollected: ledger ? Number(ledger.cash_collected) : 0,
      settled: ledger ? Boolean(ledger.settled) : false,
    };
    if (codeRow) {
      order.attemptsLeft = MAX_CODE_ATTEMPTS - Number(codeRow.attempts);
      order.codeLocked = Number(codeRow.attempts) >= MAX_CODE_ATTEMPTS;
      // The 4-digit code is visible to the customer only. Shops, riders and admin never receive it.
      if (viewer.role === 'customer' && r.customer_id === viewer.id) order.code = codeRow.code;
    }
    if (r.rider_id && order.rider && order.rider.lat !== null && order.rider.lat !== undefined) {
      const remaining = haversineKm({ lat: order.rider.lat, lng: order.rider.lng! }, { lat: order.dropLat, lng: order.dropLng });
      order.etaMins = r.status === 'ARRIVED' ? 0 : travelMins(remaining);
      order.distanceKm = Math.round(remaining * 10) / 10;
    } else if (['PACKED', 'RIDER_ASSIGNED'].includes(r.status)) {
      order.etaMins = travelMins(distanceKm) + 6;
    } else {
      order.etaMins = travelMins(distanceKm);
    }
    return order;
  });
}

export async function loadOrder(env: Env, id: string, viewer: Viewer): Promise<Order | null> {
  const row = await env.DB.prepare(`${ORDER_SELECT} WHERE o.id = ?`).bind(id).first<any>();
  if (!row) return null;
  const [order] = await loadOrders(env, [row], viewer);
  return order ?? null;
}

export async function loadOrderRows(env: Env, where: string, params: unknown[], limit = 60, orderBy = 'o.created_at DESC'): Promise<any[]> {
  const res = await env.DB.prepare(`${ORDER_SELECT} WHERE ${where} ORDER BY ${orderBy} LIMIT ${limit}`).bind(...params).all<any>();
  return res.results ?? [];
}

export function orderBelongsToViewer(order: Order, viewer: Viewer): boolean {
  if (viewer.role === 'admin') return true;
  if (viewer.role === 'customer') return order.customerId === viewer.id;
  if (viewer.role === 'rider') return order.riderId === viewer.id;
  return false;
}
