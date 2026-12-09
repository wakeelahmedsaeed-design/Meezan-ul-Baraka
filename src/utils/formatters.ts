import { Timestamp } from 'firebase/firestore';
import type {
  DateFilterPreset,
  InventoryItem,
  OrderItemRow,
  OrderStatus,
  ReceiptData,
  SaleLineItem,
} from '../types/store';

export const STORE_NAME_URDU = 'میزان البرکۃ';
export const STORE_SUBTITLE_URDU = 'کریانہ اسٹور';

export const UNIT_OPTIONS = ['کلو', 'گرام', 'پیکٹ', 'درجن', 'لیٹر', 'عدد'] as const;

export const EXPENSE_CATEGORIES = [
  'بجلی بل',
  'دکان کرایہ',
  'لوڈنگ / ٹرانسپورٹ',
  'مزدوری',
  'پیکنگ سامان',
  'متفرق خرچ',
] as const;

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysAgoDateStr(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthStartDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function isDateInRange(
  dateStr: string,
  preset: DateFilterPreset,
  customStart: string,
  customEnd: string,
): boolean {
  if (preset === 'all') return true;
  if (!dateStr) return false;
  const today = getTodayDateStr();
  if (preset === 'today') return dateStr === today;
  if (preset === 'week') {
    const start = getDaysAgoDateStr(6);
    return dateStr >= start && dateStr <= today;
  }
  if (preset === 'month') {
    const start = getMonthStartDateStr();
    return dateStr >= start && dateStr <= today;
  }
  if (preset === 'custom') {
    if (customStart && dateStr < customStart) return false;
    if (customEnd && dateStr > customEnd) return false;
    return true;
  }
  return true;
}

export function timestampToDateStr(ts?: Timestamp): string {
  if (!ts) return getTodayDateStr();
  const d = ts.toDate();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatTimestampUrdu(ts?: Timestamp): string {
  if (!ts) return 'ابھی';
  const d = ts.toDate();
  return d.toLocaleString('ur-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCurrency(amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  return `${rounded.toLocaleString('en-US')} روپے`;
}

export function formatNumber(n: number): string {
  const rounded = Math.round((Number(n) || 0) * 100) / 100;
  return rounded.toLocaleString('en-US');
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'زیر التواء';
    case 'delivered':
      return 'ڈیلیور شدہ';
    case 'converted':
      return 'سیل میں تبدیل';
    case 'cancelled':
      return 'منسوخ';
  }
}

export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `92${digits}`;
  }
  return digits;
}

export function buildWhatsAppReceiptText(receipt: ReceiptData): string {
  const lines = [
    `*${STORE_NAME_URDU} — ${STORE_SUBTITLE_URDU}*`,
    `${receipt.title}`,
    `نمبر: ${receipt.billNumber} | تاریخ: ${receipt.dateStr}`,
    receipt.customerName ? `کسٹمر: ${receipt.customerName}` : '',
    receipt.customerPhone ? `فون: ${receipt.customerPhone}` : '',
    receipt.customerAddress ? `پتہ: ${receipt.customerAddress}` : '',
    '------------------------',
    ...receipt.lines.map((line, idx) => {
      if (typeof line.total === 'number') {
        return `${idx + 1}. ${line.name} (${line.qtyLabel}) — ${line.total.toLocaleString('en-US')} روپے`;
      }
      return `${idx + 1}. ${line.name} — ${line.qtyLabel}`;
    }),
    '------------------------',
    typeof receipt.totalAmount === 'number'
      ? `*کل رقم: ${receipt.totalAmount.toLocaleString('en-US')} روپے*`
      : '',
    `ادائیگی: ${receipt.paymentTypeLabel}`,
    receipt.notes ? `نوٹ: ${receipt.notes}` : '',
    'خریداری کا شکریہ!',
  ];
  return lines.filter(Boolean).join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function normalizeText(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '')
    .replace(/\s+/g, ' ');
}

function convertUrduDigitsToAscii(str: string): string {
  const urduNums = '۰۱۲۳۴۵۶۷۸۹';
  const arabicNums = '٠١٢٣٤٥٦٧٨٩';
  return str.replace(/[۰-۹٠-٩]/g, (ch) => {
    const uIdx = urduNums.indexOf(ch);
    if (uIdx !== -1) return String(uIdx);
    const aIdx = arabicNums.indexOf(ch);
    if (aIdx !== -1) return String(aIdx);
    return ch;
  });
}

export function parseWeightToQuantity(weightStr: string, itemUnit: string): number {
  const clean = convertUrduDigitsToAscii(weightStr).trim().toLowerCase();
  if (!clean) return 1;

  // Common Urdu fractional phrases
  if (clean.includes('آدھا') || clean.includes('ادھا')) {
    return itemUnit === 'گرام' ? 500 : 0.5;
  }
  if (clean.includes('پاؤ') || clean.includes('پاو')) {
    return itemUnit === 'گرام' ? 250 : 0.25;
  }
  if (clean.includes('ڈیڑھ')) {
    return 1.5;
  }
  if (clean.includes('ڈھائی')) {
    return 2.5;
  }

  const numMatch = clean.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 1;
  const val = parseFloat(numMatch[1]);
  if (!Number.isFinite(val) || val <= 0) return 1;

  // Convert grams to kg if inventory item unit is کلو
  const isGramsInput =
    clean.includes('گرام') || /\b(g|gm|gms|gram|grams)\b/.test(clean);
  if (isGramsInput && (itemUnit === 'کلو' || itemUnit.toLowerCase() === 'kg')) {
    return Math.round((val / 1000) * 1000) / 1000;
  }

  // Convert kg to grams if inventory item unit is گرام
  const isKgInput = clean.includes('کلو') || /\b(kg|kgs)\b/.test(clean);
  if (isKgInput && itemUnit === 'گرام') {
    return val * 1000;
  }

  return val;
}

export function parseOrderItemsForSale(
  orderItems: OrderItemRow[],
  inventoryItems: InventoryItem[],
): {
  lineItems: SaleLineItem[];
  matchedCount: number;
  unmatchedCount: number;
} {
  let matchedCount = 0;
  let unmatchedCount = 0;

  const lineItems: SaleLineItem[] = orderItems.map((row) => {
    const targetName = normalizeText(row.name);
    const matched =
      inventoryItems.find((inv) => normalizeText(inv.name) === targetName) ||
      inventoryItems.find(
        (inv) =>
          normalizeText(inv.name).includes(targetName) ||
          targetName.includes(normalizeText(inv.name)),
      );

    if (matched) {
      matchedCount += 1;
      const qty = parseWeightToQuantity(row.weight, matched.unit);
      const rate = Number(matched.saleRate) || 0;
      const total = Math.round(qty * rate * 100) / 100;
      return {
        itemId: matched.id,
        name: matched.name,
        unit: matched.unit,
        quantity: qty,
        rate,
        total,
      };
    }

    unmatchedCount += 1;
    const qty = parseWeightToQuantity(row.weight, 'عدد');
    return {
      itemId: '',
      name: row.name.trim(),
      unit: row.weight.trim() || 'عدد',
      quantity: qty,
      rate: 0,
      total: 0,
    };
  });

  return { lineItems, matchedCount, unmatchedCount };
}
