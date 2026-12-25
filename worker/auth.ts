import { TERMS_VERSION, type User, type Role } from '../shared/types';

const encoder = new TextEncoder();

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(value: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(value.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function randomToken(bytes = 32): string {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function randomSalt(): string {
  return randomToken(16);
}

export async function sha256Hex(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations: 50000, hash: 'SHA-256' },
    key,
    256,
  );
  return hex(new Uint8Array(bits));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface UserRow {
  id: string;
  name: string;
  phone: string;
  role: Role;
  dob: string | null;
  state_code: string;
  blocked: number;
  status?: string | null;
  shop_name?: string | null;
  google_sub?: string | null;
  email?: string | null;
  picture?: string | null;
  terms_accepted_at?: number | null;
  terms_version?: string | null;
  age_confirmed?: number | null;
}

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    role: row.role,
    dob: row.dob,
    stateCode: row.state_code,
    status: (row.status as User['status']) ?? null,
    shopName: row.shop_name ?? null,
    email: row.email ?? null,
    picture: row.picture ?? null,
    termsAccepted: Boolean(row.terms_accepted_at) && row.terms_version === TERMS_VERSION,
  };
}

export const SESSION_COOKIE = 'br_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
