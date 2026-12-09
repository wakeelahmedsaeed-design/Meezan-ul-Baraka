import {
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { Plus, Trash2, Truck } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { DateFilterPreset, InventoryItem, PurchaseRecord } from '../../types/store';
import {
  createSafeId,
  formatCurrency,
  formatNumber,
  getTodayDateStr,
  isDateInRange,
  UNIT_OPTIONS,
} from '../../utils/formatters';

interface PurchasesTabProps {
  purchases: PurchaseRecord[];
  inventoryItems: InventoryItem[];
  datePreset: DateFilterPreset;
  customStart: string;
  customEnd: string;
}

export function PurchasesTab({
  purchases,
  inventoryItems,
  datePreset,
  customStart,
  customEnd,
}: PurchasesTabProps) {
  const [dateStr, setDateStr] = useState(getTodayDateStr());
  const [supplierName, setSupplierName] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [itemName, setItemName] = useState('');
  const [unit, setUnit] = useState<string>('کلو');
  const [quantity, setQuantity] = useState('');
  const [purchaseRate, setPurchaseRate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredPurchases = useMemo(
    () =>
      purchases.filter((p) =>
        isDateInRange(p.dateStr, datePreset, customStart, customEnd),
      ),
    [purchases, datePreset, customStart, customEnd],
  );

  const totalPurchases = useMemo(
    () => filteredPurchases.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0),
    [filteredPurchases],
  );

  const handleSelectItem = (itemId: string) => {
    setSelectedItemId(itemId);
    const found = inventoryItems.find((i) => i.id === itemId);
    if (found) {
      setItemName(found.name);
      setUnit(found.unit);
      setPurchaseRate(String(found.purchaseRate));
    }
  };

  const calculatedTotal =
    Math.round((Number(quantity) || 0) * (Number(purchaseRate) || 0) * 100) / 100;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg('');

    const cleanSupplier = supplierName.trim() || 'ہول سیلر / سپلائر';
    const cleanItemName = itemName.trim();
    const qty = Number(quantity) || 0;
    const rate = Math.max(0, Number(purchaseRate) || 0);

    if (!cleanItemName || qty <= 0) {
      setErrorMsg('براہِ کرم آئٹم کا نام اور درست مقدار درج کریں۔');
      return;
    }

    setSaving(true);
    const purchaseId = createSafeId('pur');
    const totalAmount = Math.round(qty * rate * 100) / 100;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'purchases', purchaseId), {
        dateStr,
        supplierName: cleanSupplier.slice(0, 120),
        itemId: selectedItemId,
        itemName: cleanItemName.slice(0, 120),
        unit: unit.slice(0, 30),
        quantity: qty,
        purchaseRate: rate,
        totalAmount,
        notes: notes.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });

      if (selectedItemId) {
        const inv = inventoryItems.find((i) => i.id === selectedItemId);
        if (inv) {
          const updatedStock = Math.round((inv.stock + qty) * 1000) / 1000;
          batch.update(doc(db, 'items', selectedItemId), {
            stock: increment(qty),
            purchaseRate: rate,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'public_items', selectedItemId), {
            inStock: updatedStock > 0,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();

      setSupplierName('');
      setSelectedItemId('');
      setItemName('');
      setQuantity('');
      setPurchaseRate('');
      setNotes('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'purchases', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `purchases/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-[#ECF5EE] pb-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F291A]">نئی خرید (Stock Purchase)</h2>
            <p className="text-xs text-[#5C7866]">
              اسٹاک آئٹم منتخب کرنے پر موجودہ اسٹاک خودکار بڑھ جائے گا
            </p>
          </div>
          <div className="text-left">
            <div className="text-xs text-[#5C7866]">کل خرید رقم</div>
            <div className="font-tabular text-lg font-bold text-[#15803D]">
              {formatCurrency(calculatedTotal)}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
            <label className="block text-xs font-semibold text-[#3D5A47]">
              سپلائر / ہول سیلر کا نام
            </label>
            <input
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="مثال: المدینہ ہول سیل"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">
              اسٹاک آئٹم منتخب کریں
            </label>
            <select
              value={selectedItemId}
              onChange={(e) => handleSelectItem(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            >
              <option value="">-- خود لکھیں / نیا آئٹم --</option>
              {inventoryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} (اسٹاک: {formatNumber(it.stock)} {it.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">
              آئٹم کا نام <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="آئٹم کا نام"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">یونٹ</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            >
              {UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">
              مقدار <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">خرید ریٹ</label>
            <input
              type="number"
              step="any"
              min="0"
              value={purchaseRate}
              onChange={(e) => setPurchaseRate(e.target.value)}
              placeholder="0"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">نوٹ (اختیاری)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="بل نمبر یا تفصیل"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
          </div>

          {errorMsg && (
            <div className="sm:col-span-2 lg:col-span-4 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2 bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'محفوظ ہو رہا ہے...' : 'خرید محفوظ کریں'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#ECF5EE] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0F291A]">خرید کا ریکارڈ ({filteredPurchases.length})</h3>
          <div className="text-xs text-[#3D5A47]">
            کل خرید:{' '}
            <span className="font-tabular font-bold text-[#0F291A]">
              {formatCurrency(totalPurchases)}
            </span>
          </div>
        </div>

        {filteredPurchases.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Truck className="w-8 h-8 mx-auto text-[#5C7866]" />
            <div className="text-xs text-[#5C7866]">اس تاریخ میں کوئی خرید درج نہیں ہے۔</div>
          </div>
        ) : (
          <div className="divide-y divide-[#ECF5EE]">
            {filteredPurchases.map((p) => (
              <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-[#5C7866]">
                    <span className="font-tabular">{p.dateStr}</span>
                    <span aria-hidden="true">·</span>
                    <span>{p.supplierName}</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F291A]">
                    {p.itemName} — {formatNumber(p.quantity)} {p.unit}
                  </div>
                  <div className="text-xs text-[#4A6B55]">
                    ریٹ: {formatNumber(p.purchaseRate)} روپے {p.notes ? `· ${p.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="font-tabular text-sm font-bold text-[#0F291A]">
                    {formatCurrency(p.totalAmount)}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50"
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
