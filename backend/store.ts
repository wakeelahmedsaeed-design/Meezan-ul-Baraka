import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AdminCreds {
  adminId: string;
  passwordHash: string;
  updatedAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  adminId: string;
  expiresAt: number;
}

export interface StoreInventoryItem {
  id: string;
  name: string;
  unit: string;
  purchaseRate: number;
  saleRate: number;
  stock: number;
  lowStockAlert: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreOrderItemRow {
  name: string;
  weight: string;
}

export interface StoreCustomerOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  orderItems: StoreOrderItemRow[];
  itemsSummary: string;
  notes: string;
  status: 'pending' | 'delivered' | 'converted' | 'cancelled';
  convertedSaleId: string;
  submissionKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoreSaleLineItem {
  itemId: string;
  name: string;
  unit: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface StoreSaleRecord {
  id: string;
  billNumber: string;
  dateStr: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  paymentType: 'cash' | 'udhar';
  totalAmount: number;
  paidAmount: number;
  lineItems: StoreSaleLineItem[];
  sourceOrderId: string;
  notes: string;
  createdAt: string;
}

export interface StorePurchaseRecord {
  id: string;
  dateStr: string;
  supplierName: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  purchaseRate: number;
  totalAmount: number;
  notes: string;
  createdAt: string;
}

export interface StoreCustomerLedger {
  id: string;
  name: string;
  phone: string;
  address: string;
  totalUdhar: number;
  totalRecovery: number;
  balance: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreUdharEntry {
  id: string;
  customerId: string;
  customerName: string;
  type: 'udhar' | 'recovery';
  amount: number;
  dateStr: string;
  saleId: string;
  note: string;
  createdAt: string;
}

export interface StoreExpenseRecord {
  id: string;
  dateStr: string;
  category: string;
  description: string;
  amount: number;
  createdAt: string;
}

export interface StoreData {
  adminCreds: AdminCreds | null;
  sessions: SessionRecord[];
  items: StoreInventoryItem[];
  orders: StoreCustomerOrder[];
  sales: StoreSaleRecord[];
  purchases: StorePurchaseRecord[];
  customers: StoreCustomerLedger[];
  udharEntries: StoreUdharEntry[];
  expenses: StoreExpenseRecord[];
}

export type StorageMode = 'upstash-redis' | 'local-file' | 'vercel-ephemeral';

const STORE_KEY = 'meezan_ul_baraka_store_v1';
const LOCAL_DATA_FILE = path.resolve(process.cwd(), 'data', 'store.json');
const VERCEL_TMP_FILE = '/tmp/meezan_ul_baraka_store.json';

function createEmptyStore(): StoreData {
  return {
    adminCreds: null,
    sessions: [],
    items: [],
    orders: [],
    sales: [],
    purchases: [],
    customers: [],
    udharEntries: [],
    expenses: [],
  };
}

function normalizeStore(raw: Partial<StoreData> | null | undefined): StoreData {
  const empty = createEmptyStore();
  if (!raw || typeof raw !== 'object') return empty;
  return {
    adminCreds: raw.adminCreds && typeof raw.adminCreds === 'object' ? raw.adminCreds : null,
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    items: Array.isArray(raw.items) ? raw.items : [],
    orders: Array.isArray(raw.orders) ? raw.orders : [],
    sales: Array.isArray(raw.sales) ? raw.sales : [],
    purchases: Array.isArray(raw.purchases) ? raw.purchases : [],
    customers: Array.isArray(raw.customers) ? raw.customers : [],
    udharEntries: Array.isArray(raw.udharEntries) ? raw.udharEntries : [],
    expenses: Array.isArray(raw.expenses) ? raw.expenses : [],
  };
}

function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (!url || !token) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return { url: url.replace(/\/+$/, ''), token };
  } catch {
    return null;
  }
}

export function getStorageMode(): StorageMode {
  if (getRedisConfig()) return 'upstash-redis';
  if (process.env.VERCEL) return 'vercel-ephemeral';
  return 'local-file';
}

let memoryStoreCache: StoreData | null = null;

export async function readStore(): Promise<StoreData> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/get/${encodeURIComponent(STORE_KEY)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
      });
      if (res.ok) {
        const body = (await res.json()) as { result?: string | null };
        if (typeof body.result === 'string' && body.result.length > 0) {
          const parsed = normalizeStore(JSON.parse(body.result) as Partial<StoreData>);
          memoryStoreCache = parsed;
          return parsed;
        }
        return createEmptyStore();
      }
    } catch (err) {
      console.error('Upstash Redis read error:', err);
    }
  }

  const filePath = process.env.VERCEL ? VERCEL_TMP_FILE : LOCAL_DATA_FILE;
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = normalizeStore(JSON.parse(raw) as Partial<StoreData>);
      memoryStoreCache = parsed;
      return parsed;
    }
  } catch (err) {
    console.error('Local store read error:', err);
  }

  if (memoryStoreCache) return memoryStoreCache;
  memoryStoreCache = createEmptyStore();
  return memoryStoreCache;
}

export async function writeStore(data: StoreData): Promise<void> {
  const now = Date.now();
  data.sessions = data.sessions.filter((s) => s.expiresAt > now).slice(-20);
  memoryStoreCache = data;
  const serialized = JSON.stringify(data);

  const redis = getRedisConfig();
  if (redis) {
    const res = await fetch(`${redis.url}/set/${encodeURIComponent(STORE_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(serialized),
    });
    if (!res.ok) {
      throw new Error(`Redis write failed with status ${res.status}`);
    }
    return;
  }

  const filePath = process.env.VERCEL ? VERCEL_TMP_FILE : LOCAL_DATA_FILE;
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = `${filePath}.tmp`;
  fs.writeFileSync(tmpFile, serialized, 'utf8');
  fs.renameSync(tmpFile, filePath);
}

// --- Password & Session Cryptography ---

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashToken(token: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex');
}

export function createSessionToken(adminId: string): {
  rawToken: string;
  record: SessionRecord;
} {
  const payload = Buffer.from(
    JSON.stringify({
      adminId,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      nonce: crypto.randomBytes(16).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const rawToken = `${payload}.${sig}`;
  return {
    rawToken,
    record: {
      tokenHash: hashToken(rawToken),
      adminId,
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
    },
  };
}

export function verifyStatelessToken(rawToken: string): string | null {
  const parts = rawToken.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      adminId?: string;
      exp?: number;
    };
    if (!decoded.adminId || !decoded.exp || decoded.exp <= Date.now()) {
      return null;
    }
    return decoded.adminId;
  } catch {
    return null;
  }
}

export function createSafeId(prefix: string): string {
  const rand = crypto.randomBytes(4).toString('hex');
  return `${prefix}_${Date.now()}_${rand}`;
}
