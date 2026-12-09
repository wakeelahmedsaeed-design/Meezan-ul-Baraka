import { Timestamp } from 'firebase/firestore';

export type OrderStatus = 'pending' | 'delivered' | 'converted' | 'cancelled';
export type PaymentType = 'cash' | 'udhar';
export type UdharEntryType = 'udhar' | 'recovery';
export type DateFilterPreset = 'today' | 'week' | 'month' | 'all' | 'custom';
export type AdminTab = 'dashboard' | 'orders' | 'sales' | 'items' | 'purchases' | 'udhar' | 'expenses';

export interface PublicItem {
  id: string;
  name: string;
  unit: string;
  saleRate: number;
  inStock: boolean;
  updatedAt?: Timestamp;
}

export interface InventoryItem {
  id: string;
  name: string;
  unit: string;
  purchaseRate: number;
  saleRate: number;
  stock: number;
  lowStockAlert: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItemRow {
  name: string;
  weight: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  orderItems: OrderItemRow[];
  itemsSummary: string;
  notes: string;
  status: OrderStatus;
  convertedSaleId: string;
  submissionKey: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SaleLineItem {
  itemId: string;
  name: string;
  unit: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface SaleRecord {
  id: string;
  billNumber: string;
  dateStr: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  paymentType: PaymentType;
  totalAmount: number;
  paidAmount: number;
  lineItems: SaleLineItem[];
  sourceOrderId: string;
  notes: string;
  createdAt?: Timestamp;
}

export interface PurchaseRecord {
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
  createdAt?: Timestamp;
}

export interface CustomerLedger {
  id: string;
  name: string;
  phone: string;
  address: string;
  totalUdhar: number;
  totalRecovery: number;
  balance: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UdharEntry {
  id: string;
  customerId: string;
  customerName: string;
  type: UdharEntryType;
  amount: number;
  dateStr: string;
  saleId: string;
  note: string;
  createdAt?: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  dateStr: string;
  category: string;
  description: string;
  amount: number;
  createdAt?: Timestamp;
}

export interface ReceiptData {
  title: string;
  billNumber: string;
  dateStr: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  paymentTypeLabel: string;
  lines: Array<{
    name: string;
    qtyLabel: string;
    rate?: number;
    total?: number;
  }>;
  totalAmount?: number;
  paidAmount?: number;
  notes?: string;
}
