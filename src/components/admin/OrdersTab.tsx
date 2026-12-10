import {
  CheckCircle2,
  MessageCircle,
  Phone,
  Printer,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { apiRequest, ApiError } from '../../lib/api';
import type {
  CustomerOrder,
  DateFilterPreset,
  InventoryItem,
  OrderStatus,
  ReceiptData,
  SaleLineItem,
  SaleRecord,
} from '../../types/store';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatNumber,
  formatTimestampUrdu,
  getOrderStatusLabel,
  getTodayDateStr,
  isDateInRange,
  isoToDateStr,
  parseOrderItemsForSale,
} from '../../utils/formatters';

interface OrdersTabProps {
  token: string;
  orders: CustomerOrder[];
  inventoryItems: InventoryItem[];
  datePreset: DateFilterPreset;
  customStart: string;
  customEnd: string;
  onShowReceipt: (receipt: ReceiptData) => void;
  onOrdersUpdated: (orders: CustomerOrder[]) => void;
  onOrderConverted: (payload: {
    orders: CustomerOrder[];
    sales: SaleRecord[];
    items: InventoryItem[];
  }) => void;
}

export function OrdersTab({
  token,
  orders,
  inventoryItems,
  datePreset,
  customStart,
  customEnd,
  onShowReceipt,
  onOrdersUpdated,
  onOrderConverted,
}: OrdersTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingOrder, setEditingOrder] = useState<CustomerOrder | null>(null);
  const [editableLines, setEditableLines] = useState<SaleLineItem[]>([]);

  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      const dStr = isoToDateStr(ord.createdAt);
      return isDateInRange(dStr, datePreset, customStart, customEnd);
    });
  }, [orders, statusFilter, datePreset, customStart, customEnd]);

  const handleStatusChange = async (order: CustomerOrder, newStatus: 'pending' | 'delivered' | 'cancelled') => {
    if (busyId) return;
    setBusyId(order.id);
    setFeedback(null);
    try {
      const res = await apiRequest<{ orders: CustomerOrder[] }>(
        `/api/admin/orders/${encodeURIComponent(order.id)}/status`,
        {
          method: 'PATCH',
          token,
          body: { status: newStatus },
        },
      );
      onOrdersUpdated(res.orders);
      setFeedback({
        type: 'ok',
        text: `آرڈر ${order.orderNumber} کا اسٹیٹس "${getOrderStatusLabel(newStatus)}" کر دیا گیا۔`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof ApiError ? error.message : 'اسٹیٹس اپ ڈیٹ کرنے میں خرابی پیش آئی۔',
      });
    } finally {
      setBusyId(null);
    }
  };

  const executeConversion = async (order: CustomerOrder, lines: SaleLineItem[]) => {
    if (order.status === 'converted' || order.convertedSaleId) {
      setFeedback({
        type: 'err',
        text: 'یہ آرڈر پہلے ہی سیل میں تبدیل ہو چکا ہے (ڈپلیکیٹ سے بچاؤ)۔',
      });
      return;
    }

    setBusyId(order.id);
    setFeedback(null);

    try {
      const res = await apiRequest<{
        sale: SaleRecord;
        orders: CustomerOrder[];
        sales: SaleRecord[];
        items: InventoryItem[];
      }>(`/api/admin/orders/${encodeURIComponent(order.id)}/convert`, {
        method: 'POST',
        token,
        body: { lineItems: lines },
      });

      setEditingOrder(null);
      onOrderConverted({
        orders: res.orders,
        sales: res.sales,
        items: res.items,
      });

      setFeedback({
        type: 'ok',
        text: `آرڈر ${order.orderNumber} ایک کلک میں سیل بل ${res.sale.billNumber} میں تبدیل اور اسٹاک سے منہا ہو گیا۔`,
      });

      onShowReceipt({
        title: 'سیل بل رسید (آن لائن آرڈر)',
        billNumber: res.sale.billNumber,
        dateStr: res.sale.dateStr || getTodayDateStr(),
        customerName: order.customerName || 'آن لائن کسٹمر',
        customerPhone: order.customerPhone,
        customerAddress: order.customerAddress,
        paymentTypeLabel: 'نقد / کیش آن ڈیلیوری',
        lines: res.sale.lineItems.map((l) => ({
          name: l.name,
          qtyLabel: `${formatNumber(l.quantity)} ${l.unit}`,
          rate: l.rate,
          total: l.total,
        })),
        totalAmount: res.sale.totalAmount,
        paidAmount: res.sale.paidAmount,
        notes: order.notes,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof ApiError ? error.message : 'سیل کنورژن میں خرابی پیش آئی۔',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOneClickConvert = async (order: CustomerOrder) => {
    if (busyId) return;
    if (order.status === 'converted' || order.convertedSaleId) {
      setFeedback({
        type: 'err',
        text: 'یہ آرڈر پہلے ہی سیل میں شامل ہو چکا ہے۔',
      });
      return;
    }

    const parsed = parseOrderItemsForSale(order.orderItems, inventoryItems);
    if (parsed.unmatchedCount === 0 && parsed.lineItems.every((l) => l.rate > 0)) {
      await executeConversion(order, parsed.lineItems);
    } else {
      setEditableLines(parsed.lineItems);
      setEditingOrder(order);
    }
  };

  const handleOpenOrderSlip = (order: CustomerOrder) => {
    onShowReceipt({
      title: 'آرڈر ڈیلیوری سلپ',
      billNumber: order.orderNumber,
      dateStr: isoToDateStr(order.createdAt),
      customerName: order.customerName || 'خریدار',
      customerPhone: order.customerPhone,
      customerAddress: order.customerAddress,
      paymentTypeLabel: getOrderStatusLabel(order.status),
      lines: order.orderItems.map((it) => ({
        name: it.name,
        qtyLabel: it.weight,
      })),
      notes: order.notes,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F291A]">کسٹمر آرڈرز</h2>
          <p className="text-xs text-[#5C7866]">
            آن لائن فارم سے آنے والے آرڈرز براہِ راست یہاں ظاہر ہوتے ہیں
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#ECF5EE] border border-[#D5E6D8] rounded-xl">
          {(
            [
              ['all', 'تمام'],
              ['pending', 'زیر التواء'],
              ['delivered', 'ڈیلیور شدہ'],
              ['converted', 'سیل میں تبدیل'],
              ['cancelled', 'منسوخ'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-white text-[#15803D] shadow-xs'
                  : 'text-[#3D5A47] hover:text-[#0F291A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#D5E6D8] rounded-2xl p-8 text-center space-y-2">
          <ShoppingBag className="w-8 h-8 mx-auto text-[#5C7866]" />
          <div className="text-sm font-bold text-[#112418]">اس فلٹر میں کوئی آرڈر موجود نہیں</div>
          <p className="text-xs text-[#5C7866]">
            جب خریدار فارم کے ذریعے آرڈر بھیجیں گے تو وہ فوراً یہاں نظر آئیں گے۔
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const isConverted = order.status === 'converted' || Boolean(order.convertedSaleId);
            const parsedPreview = parseOrderItemsForSale(order.orderItems, inventoryItems);
            const waMsg = `السلام علیکم! میزان البرکۃ سے آپ کا آرڈر (${order.orderNumber}) موصول ہو گیا ہے۔\nسامان: ${order.itemsSummary}`;

            return (
              <article
                key={order.id}
                className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[#ECF5EE] pb-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#5C7866]">
                        <span className="font-tabular font-bold text-[#15803D]">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestampUrdu(order.createdAt)}</span>
                      </div>
                      <h3 className="text-base font-bold text-[#0F291A] mt-0.5">
                        {order.customerName || 'نام درج نہیں'}
                      </h3>
                    </div>
                    <span
                      className={`text-xs font-bold whitespace-nowrap ${
                        order.status === 'pending'
                          ? 'text-amber-700'
                          : order.status === 'converted'
                            ? 'text-[#15803D]'
                            : order.status === 'delivered'
                              ? 'text-emerald-700'
                              : 'text-red-700'
                      }`}
                    >
                      {getOrderStatusLabel(order.status)}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#3D5A47]">
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={`tel:${order.customerPhone}`}
                        className="inline-flex items-center gap-1 font-tabular font-semibold text-[#15803D] hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{order.customerPhone}</span>
                      </a>
                      <a
                        href={buildWhatsAppUrl(order.customerPhone, waMsg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واٹس ایپ رابطہ</span>
                      </a>
                    </div>
                    <div>
                      <span className="font-semibold text-[#112418]">پتہ: </span>
                      <span>{order.customerAddress}</span>
                    </div>
                  </div>

                  <div className="bg-[#F6FAF6] border border-[#E2EFE5] rounded-xl p-3 space-y-1.5">
                    <div className="text-xs font-bold text-[#3D5A47]">آرڈر کردہ سامان:</div>
                    {order.orderItems.map((it, i) => (
                      <div key={i} className="flex justify-between text-xs text-[#112418]">
                        <span className="font-semibold">{it.name}</span>
                        <span className="text-[#3D5A47]">{it.weight}</span>
                      </div>
                    ))}
                    {parsedPreview.matchedCount > 0 && !isConverted && (
                      <div className="pt-1.5 border-t border-[#D5E6D8] text-xs text-[#15803D]">
                        اسٹاک میچ: {parsedPreview.matchedCount} آئٹم (تخمینی رقم:{' '}
                        {formatCurrency(
                          parsedPreview.lineItems.reduce((s, l) => s + l.total, 0),
                        )}
                        )
                      </div>
                    )}
                    {order.notes && (
                      <div className="pt-1 text-xs text-[#5C7866]">نوٹ: {order.notes}</div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isConverted || busyId === order.id || order.status === 'cancelled'}
                    onClick={() => handleOneClickConvert(order)}
                    className={`flex-1 min-h-[42px] px-3 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                      isConverted
                        ? 'bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] cursor-default'
                        : 'bg-[#15803D] text-white hover:bg-[#166534] disabled:opacity-50'
                    }`}
                  >
                    {isConverted
                      ? 'سیل میں شامل ہو چکا ہے'
                      : busyId === order.id
                        ? 'محفوظ ہو رہا ہے...'
                        : 'ایک کلک سیل کنورژن'}
                  </button>

                  {order.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleStatusChange(order, 'delivered')}
                      className="min-h-[42px] px-3 py-2 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-semibold rounded-xl hover:bg-[#DCFCE7] transition-colors flex items-center gap-1 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>ڈیلیور</span>
                    </button>
                  )}

                  {order.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleStatusChange(order, 'cancelled')}
                      className="min-h-[42px] px-2.5 py-2 bg-red-50 text-red-700 border border-red-200 text-xs font-semibold rounded-xl hover:bg-red-100 transition-colors flex items-center gap-1 whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>منسوخ</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenOrderSlip(order)}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200 transition-colors"
                    title="تھرمل پرنٹ / واٹس ایپ سلپ"
                    aria-label="تھرمل پرنٹ سلپ"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 bg-[#ECF5EE] border-b border-[#D5E6D8] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F291A]">
                  آرڈر {editingOrder.orderNumber} — ریٹ کی تصدیق
                </h3>
                <p className="text-xs text-[#4A6B55]">
                  جو آئٹم اسٹاک میں موجود نہیں تھے ان کا سیل ریٹ درج کر کے محفوظ کریں
                </p>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {editableLines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-[#F6FAF6] border border-[#D5E6D8] rounded-xl p-2.5 text-xs"
                >
                  <div className="col-span-5">
                    <div className="font-bold text-[#112418]">{line.name}</div>
                    <div className="text-xs text-[#5C7866]">
                      {line.itemId ? 'اسٹاک سے میچ شدہ (کٹوتی ہو گی)' : 'نیا/کھلا آئٹم'}
                    </div>
                  </div>
                  <div className="col-span-3">
                    <label className="block text-xs text-[#5C7866]">مقدار ({line.unit})</label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={line.quantity}
                      onChange={(e) => {
                        const qty = Math.max(0.01, Number(e.target.value) || 0);
                        setEditableLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, quantity: qty, total: Math.round(qty * l.rate * 100) / 100 }
                              : l,
                          ),
                        );
                      }}
                      className="w-full mt-0.5 px-2 py-1.5 bg-white border border-[#C6E0CC] rounded-lg font-tabular"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-xs text-[#5C7866]">ریٹ (روپے)</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={line.rate}
                      onChange={(e) => {
                        const rate = Math.max(0, Number(e.target.value) || 0);
                        setEditableLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, rate, total: Math.round(l.quantity * rate * 100) / 100 }
                              : l,
                          ),
                        );
                      }}
                      className="w-full mt-0.5 px-2 py-1.5 bg-white border border-[#C6E0CC] rounded-lg font-tabular"
                    />
                  </div>
                </div>
              ))}

              <div className="flex justify-between items-center px-2 pt-2 text-sm font-bold text-[#0F291A]">
                <span>کل بل رقم:</span>
                <span className="font-tabular text-[#15803D]">
                  {formatCurrency(editableLines.reduce((s, l) => s + l.total, 0))}
                </span>
              </div>
            </div>

            <div className="p-4 bg-[#F6FAF6] border-t border-[#D5E6D8] flex items-center gap-2">
              <button
                type="button"
                disabled={busyId === editingOrder.id}
                onClick={() => executeConversion(editingOrder, editableLines)}
                className="flex-1 min-h-[44px] bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] transition-colors"
              >
                {busyId === editingOrder.id ? 'محفوظ ہو رہا ہے...' : 'سیل محفوظ کریں اور اسٹاک کاٹیں'}
              </button>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="min-h-[44px] px-4 bg-white border border-[#D5E6D8] text-xs font-semibold text-[#3D5A47] rounded-xl hover:bg-neutral-50"
              >
                منسوخ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
