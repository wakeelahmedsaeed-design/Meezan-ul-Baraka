import {
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { Plus, Printer, Receipt, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  CustomerLedger,
  DateFilterPreset,
  InventoryItem,
  PaymentType,
  ReceiptData,
  SaleLineItem,
  SaleRecord,
} from '../../types/store';
import {
  createSafeId,
  formatCurrency,
  formatNumber,
  getTodayDateStr,
  isDateInRange,
  UNIT_OPTIONS,
} from '../../utils/formatters';

interface SalesTabProps {
  sales: SaleRecord[];
  inventoryItems: InventoryItem[];
  customers: CustomerLedger[];
  datePreset: DateFilterPreset;
  customStart: string;
  customEnd: string;
  onShowReceipt: (receipt: ReceiptData) => void;
}

export function SalesTab({
  sales,
  inventoryItems,
  customers,
  datePreset,
  customStart,
  customEnd,
  onShowReceipt,
}: SalesTabProps) {
  const [dateStr, setDateStr] = useState(getTodayDateStr());
  const [paymentType, setPaymentType] = useState<PaymentType>('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [lines, setLines] = useState<SaleLineItem[]>([
    { itemId: '', name: '', unit: 'کلو', quantity: 1, rate: 0, total: 0 },
  ]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredSales = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sales.filter((s) => {
      if (!isDateInRange(s.dateStr, datePreset, customStart, customEnd)) return false;
      if (!q) return true;
      return (
        s.billNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q) ||
        s.lineItems.some((l) => l.name.toLowerCase().includes(q))
      );
    });
  }, [sales, datePreset, customStart, customEnd, searchTerm]);

  const totalSalesAmount = useMemo(
    () => filteredSales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0),
    [filteredSales],
  );

  const billTotal = useMemo(
    () => Math.round(lines.reduce((sum, l) => sum + (Number(l.total) || 0), 0) * 100) / 100,
    [lines],
  );

  const handleSelectInventoryItem = (idx: number, itemId: string) => {
    const found = inventoryItems.find((it) => it.id === itemId);
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (!found) return { ...row, itemId: '' };
        const qty = row.quantity || 1;
        return {
          itemId: found.id,
          name: found.name,
          unit: found.unit,
          quantity: qty,
          rate: found.saleRate,
          total: Math.round(qty * found.saleRate * 100) / 100,
        };
      }),
    );
  };

  const handleUpdateLine = (idx: number, patch: Partial<SaleLineItem>) => {
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        next.total = Math.round((Number(next.quantity) || 0) * (Number(next.rate) || 0) * 100) / 100;
        return next;
      }),
    );
  };

  const handleAddLine = () => {
    if (lines.length >= 50) return;
    setLines((prev) => [
      ...prev,
      { itemId: '', name: '', unit: 'کلو', quantity: 1, rate: 0, total: 0 },
    ]);
  };

  const handleRemoveLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmitSale = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg('');

    const validLines = lines.filter((l) => l.name.trim() && l.quantity > 0);
    if (validLines.length === 0) {
      setErrorMsg('براہِ کرم کم از کم ایک آئٹم، مقدار اور ریٹ درج کریں۔');
      return;
    }

    if (paymentType === 'udhar' && !selectedCustomerId && !walkInName.trim()) {
      setErrorMsg('اُدھار بل کے لیے کسٹمر منتخب کریں یا کسٹمر کا نام درج کریں۔');
      return;
    }

    setSaving(true);
    const saleId = createSafeId('sale');
    const billNumber = `BILL-${String(Date.now()).slice(-6)}`;
    const cleanLines = validLines.map((l) => ({
      itemId: l.itemId,
      name: l.name.trim().slice(0, 120),
      unit: l.unit.trim().slice(0, 30) || 'عدد',
      quantity: Number(l.quantity),
      rate: Number(l.rate),
      total: Math.round(Number(l.quantity) * Number(l.rate) * 100) / 100,
    }));

    const finalTotal =
      Math.round(cleanLines.reduce((s, l) => s + l.total, 0) * 100) / 100;
    const paidAmount = paymentType === 'cash' ? finalTotal : 0;

    try {
      const batch = writeBatch(db);
      let finalCustomerId = selectedCustomerId;
      let finalCustomerName = walkInName.trim() || 'نقد کسٹمر';
      let finalCustomerPhone = walkInPhone.trim();

      if (paymentType === 'udhar') {
        if (selectedCustomerId) {
          const cust = customers.find((c) => c.id === selectedCustomerId);
          if (cust) {
            finalCustomerName = cust.name;
            finalCustomerPhone = cust.phone;
            batch.update(doc(db, 'customers', cust.id), {
              totalUdhar: increment(finalTotal),
              balance: increment(finalTotal),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          finalCustomerId = createSafeId('cust');
          batch.set(doc(db, 'customers', finalCustomerId), {
            name: finalCustomerName.slice(0, 100),
            phone: finalCustomerPhone.slice(0, 24),
            address: '',
            totalUdhar: finalTotal,
            totalRecovery: 0,
            balance: finalTotal,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const udharEntryId = createSafeId('udh');
        batch.set(doc(db, 'udhar_entries', udharEntryId), {
          customerId: finalCustomerId,
          customerName: finalCustomerName.slice(0, 100),
          type: 'udhar',
          amount: finalTotal > 0 ? finalTotal : 1,
          dateStr,
          saleId,
          note: `بل ${billNumber} (${cleanLines.map((l) => l.name).join('، ')})`.slice(0, 300),
          createdAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'sales', saleId), {
        billNumber,
        dateStr,
        customerId: finalCustomerId,
        customerName: finalCustomerName.slice(0, 100),
        customerPhone: finalCustomerPhone.slice(0, 24),
        paymentType,
        totalAmount: finalTotal,
        paidAmount,
        lineItems: cleanLines,
        sourceOrderId: '',
        notes: notes.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });

      // Deduct inventory stock
      const stockMap = new Map<string, number>();
      for (const l of cleanLines) {
        if (l.itemId) {
          stockMap.set(l.itemId, (stockMap.get(l.itemId) || 0) + l.quantity);
        }
      }
      for (const [itemId, qty] of stockMap.entries()) {
        const inv = inventoryItems.find((x) => x.id === itemId);
        if (inv) {
          const newStock = Math.round((inv.stock - qty) * 1000) / 1000;
          batch.update(doc(db, 'items', itemId), {
            stock: increment(-qty),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'public_items', itemId), {
            inStock: newStock > 0,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();

      onShowReceipt({
        title: 'سیل بل رسید',
        billNumber,
        dateStr,
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        paymentTypeLabel: paymentType === 'cash' ? 'نقد وصول' : 'اُدھار کھاتہ',
        lines: cleanLines.map((l) => ({
          name: l.name,
          qtyLabel: `${formatNumber(l.quantity)} ${l.unit}`,
          rate: l.rate,
          total: l.total,
        })),
        totalAmount: finalTotal,
        paidAmount,
        notes: notes.trim(),
      });

      setLines([{ itemId: '', name: '', unit: 'کلو', quantity: 1, rate: 0, total: 0 }]);
      setWalkInName('');
      setWalkInPhone('');
      setSelectedCustomerId('');
      setNotes('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `sales/${saleId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSale = async (saleId: string) => {
    try {
      await deleteDoc(doc(db, 'sales', saleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sales/${saleId}`);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-[#ECF5EE] pb-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F291A]">فوری بلنگ / نیا سیل اندراج</h2>
            <p className="text-xs text-[#5C7866]">
              آئٹم منتخب کریں، مقدار اور ریٹ لکھیں — اسٹاک خودکار کم ہو جائے گا
            </p>
          </div>
          <div className="text-left">
            <div className="text-xs text-[#5C7866]">کل بل رقم</div>
            <div className="font-tabular text-lg font-bold text-[#15803D]">
              {formatCurrency(billTotal)}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmitSale} className="space-y-4">
          <div className="space-y-2.5">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-[#F6FAF6] border border-[#E2EFE5] rounded-xl p-3"
              >
                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-[11px] font-semibold text-[#3D5A47]">
                    سامان منتخب کریں یا لکھیں
                  </label>
                  <select
                    value={line.itemId}
                    onChange={(e) => handleSelectInventoryItem(idx, e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#C6E0CC] rounded-lg text-xs"
                  >
                    <option value="">-- اسٹاک میں سے منتخب کریں (اختیاری) --</option>
                    {inventoryItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({formatNumber(it.saleRate)} / {it.unit} · باقی: {formatNumber(it.stock)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={line.name}
                    onChange={(e) => handleUpdateLine(idx, { name: e.target.value })}
                    placeholder="آئٹم کا نام"
                    className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#C6E0CC] rounded-lg text-xs"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] font-semibold text-[#3D5A47]">یونٹ</label>
                  <select
                    value={line.unit}
                    onChange={(e) => handleUpdateLine(idx, { unit: e.target.value })}
                    className="w-full min-h-[40px] px-2 py-1.5 bg-white border border-[#C6E0CC] rounded-lg text-xs"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] font-semibold text-[#3D5A47]">مقدار</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={line.quantity}
                    onChange={(e) =>
                      handleUpdateLine(idx, { quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#C6E0CC] rounded-lg text-xs font-tabular"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] font-semibold text-[#3D5A47]">ریٹ</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={line.rate}
                    onChange={(e) =>
                      handleUpdateLine(idx, { rate: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#C6E0CC] rounded-lg text-xs font-tabular"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] text-[#5C7866]">رقم</div>
                    <div className="font-tabular text-sm font-bold text-[#112418]">
                      {formatNumber(line.total)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={lines.length <= 1}
                    onClick={() => handleRemoveLine(idx)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                    aria-label="لائن ہٹائیں"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddLine}
            className="min-h-[40px] px-3.5 py-2 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>مزید آئٹم شامل کریں</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#ECF5EE]">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#3D5A47]">تاریخ</label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#3D5A47]">ادائیگی کی قسم</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECF5EE] rounded-xl min-h-[42px]">
                <button
                  type="button"
                  onClick={() => setPaymentType('cash')}
                  className={`text-xs font-bold rounded-lg transition-colors ${
                    paymentType === 'cash' ? 'bg-white text-[#15803D]' : 'text-[#3D5A47]'
                  }`}
                >
                  نقد (Cash)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('udhar')}
                  className={`text-xs font-bold rounded-lg transition-colors ${
                    paymentType === 'udhar' ? 'bg-white text-amber-800' : 'text-[#3D5A47]'
                  }`}
                >
                  اُدھار (Udhar)
                </button>
              </div>
            </div>

            {paymentType === 'udhar' ? (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#3D5A47]">
                  اُدھار کسٹمر منتخب کریں
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
                >
                  <option value="">-- نیا کسٹمر بنائیں --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (بقایا: {formatNumber(c.balance)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#3D5A47]">
                  کسٹمر کا نام (اختیاری)
                </label>
                <input
                  type="text"
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="نقد کسٹمر"
                  className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
                />
              </div>
            )}

            {paymentType === 'udhar' && !selectedCustomerId ? (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#3D5A47]">
                  نئے کسٹمر کا نام <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="نام لکھیں"
                  className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#3D5A47]">
                  فون / نوٹ (اختیاری)
                </label>
                <input
                  type="text"
                  value={walkInPhone || notes}
                  onChange={(e) => {
                    setWalkInPhone(e.target.value);
                    setNotes(e.target.value);
                  }}
                  placeholder="موبائل نمبر یا نوٹ"
                  className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
                />
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-2.5 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 bg-[#15803D] text-white text-sm font-bold rounded-xl hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Receipt className="w-4 h-4" />
            <span>{saving ? 'بل محفوظ ہو رہا ہے...' : 'بل محفوظ کریں اور رسید دیکھیں'}</span>
          </button>
        </form>
      </section>

      {/* Sales History List */}
      <section className="bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#ECF5EE] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0F291A]">فروخت (سیل) کا ریکارڈ</h3>
            <p className="text-xs text-[#5C7866]">
              تعداد: {filteredSales.length} بل · کل رقم:{' '}
              <span className="font-tabular font-bold text-[#15803D]">
                {formatCurrency(totalSalesAmount)}
              </span>
            </p>
          </div>
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بل نمبر، کسٹمر یا آئٹم تلاش کریں..."
            className="w-full sm:w-64 min-h-[40px] px-3 py-1.5 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
          />
        </div>

        {filteredSales.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5C7866]">
            اس تاریخ میں کوئی سیل ریکارڈ موجود نہیں ہے۔
          </div>
        ) : (
          <div className="divide-y divide-[#ECF5EE]">
            {filteredSales.map((sale) => (
              <div
                key={sale.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAFDF9]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-tabular font-bold text-[#15803D]">{sale.billNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-tabular text-[#5C7866]">{sale.dateStr}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-bold ${
                        sale.paymentType === 'udhar' ? 'text-amber-700' : 'text-[#15803D]'
                      }`}
                    >
                      {sale.paymentType === 'udhar' ? 'اُدھار' : 'نقد'}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#0F291A]">{sale.customerName}</div>
                  <div className="text-xs text-[#4A6B55] truncate max-w-xl">
                    {sale.lineItems.map((l) => `${l.name} (${formatNumber(l.quantity)} ${l.unit})`).join('، ')}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="font-tabular text-sm font-bold text-[#0F291A]">
                    {formatCurrency(sale.totalAmount)}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onShowReceipt({
                        title: 'سیل بل رسید',
                        billNumber: sale.billNumber,
                        dateStr: sale.dateStr,
                        customerName: sale.customerName,
                        customerPhone: sale.customerPhone,
                        paymentTypeLabel: sale.paymentType === 'udhar' ? 'اُدھار کھاتہ' : 'نقد وصول',
                        lines: sale.lineItems.map((l) => ({
                          name: l.name,
                          qtyLabel: `${formatNumber(l.quantity)} ${l.unit}`,
                          rate: l.rate,
                          total: l.total,
                        })),
                        totalAmount: sale.totalAmount,
                        paidAmount: sale.paidAmount,
                        notes: sale.notes,
                      })
                    }
                    className="min-h-[40px] px-3 py-1.5 bg-[#ECF5EE] text-[#15803D] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>رسید</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSale(sale.id)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-red-600 hover:bg-red-50"
                    aria-label="حذف کریں"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
