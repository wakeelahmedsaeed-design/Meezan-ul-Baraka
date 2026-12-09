import {
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { AlertTriangle, Edit3, Package, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { InventoryItem } from '../../types/store';
import { createSafeId, formatNumber, UNIT_OPTIONS } from '../../utils/formatters';

interface ItemsTabProps {
  items: InventoryItem[];
}

const STARTER_ITEMS = [
  { name: 'چینی', unit: 'کلو', purchaseRate: 135, saleRate: 150, stock: 100, lowStockAlert: 15 },
  { name: 'چکی آٹا', unit: 'کلو', purchaseRate: 115, saleRate: 130, stock: 200, lowStockAlert: 25 },
  { name: 'باسمتی چاول', unit: 'کلو', purchaseRate: 280, saleRate: 320, stock: 80, lowStockAlert: 10 },
  { name: 'کوکنگ آئل', unit: 'لیٹر', purchaseRate: 480, saleRate: 530, stock: 60, lowStockAlert: 10 },
  { name: 'دال مسور', unit: 'کلو', purchaseRate: 260, saleRate: 300, stock: 40, lowStockAlert: 8 },
  { name: 'چائے کی پتی', unit: 'پیکٹ', purchaseRate: 390, saleRate: 440, stock: 35, lowStockAlert: 6 },
  { name: 'نمک', unit: 'پیکٹ', purchaseRate: 40, saleRate: 55, stock: 70, lowStockAlert: 10 },
  { name: 'نہانے کا صابن', unit: 'عدد', purchaseRate: 105, saleRate: 125, stock: 50, lowStockAlert: 10 },
];

export function ItemsTab({ items }: ItemsTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<string>('کلو');
  const [purchaseRate, setPurchaseRate] = useState('');
  const [saleRate, setSaleRate] = useState('');
  const [stock, setStock] = useState('');
  const [lowStockAlert, setLowStockAlert] = useState('5');

  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (onlyLowStock && it.stock > it.lowStockAlert) return false;
      if (!q) return true;
      return it.name.toLowerCase().includes(q) || it.unit.toLowerCase().includes(q);
    });
  }, [items, search, onlyLowStock]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUnit('کلو');
    setPurchaseRate('');
    setSaleRate('');
    setStock('');
    setLowStockAlert('5');
    setErrorMsg('');
  };

  const handleEdit = (item: InventoryItem) => {
    setEditingId(item.id);
    setName(item.name);
    setUnit(item.unit);
    setPurchaseRate(String(item.purchaseRate));
    setSaleRate(String(item.saleRate));
    setStock(String(item.stock));
    setLowStockAlert(String(item.lowStockAlert));
    setErrorMsg('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg('');

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('آئٹم کا نام درج کرنا لازمی ہے۔');
      return;
    }

    const pRate = Math.max(0, Number(purchaseRate) || 0);
    const sRate = Math.max(0, Number(saleRate) || 0);
    const stk = Number(stock) || 0;
    const alertQty = Math.max(0, Number(lowStockAlert) || 0);

    setSaving(true);
    const itemId = editingId || createSafeId('item');

    try {
      const batch = writeBatch(db);
      if (editingId) {
        batch.update(doc(db, 'items', itemId), {
          name: cleanName.slice(0, 120),
          unit: unit.slice(0, 30),
          purchaseRate: pRate,
          saleRate: sRate,
          stock: stk,
          lowStockAlert: alertQty,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'items', itemId), {
          name: cleanName.slice(0, 120),
          unit: unit.slice(0, 30),
          purchaseRate: pRate,
          saleRate: sRate,
          stock: stk,
          lowStockAlert: alertQty,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'public_items', itemId), {
        name: cleanName.slice(0, 120),
        unit: unit.slice(0, 30),
        saleRate: sRate,
        inStock: stk > 0,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      resetForm();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `items/${itemId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (itemId: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'items', itemId));
      batch.delete(doc(db, 'public_items', itemId));
      await batch.commit();
      if (editingId === itemId) resetForm();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `items/${itemId}`);
    }
  };

  const handleAddStarterCatalog = async () => {
    if (saving || items.length > 0) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      STARTER_ITEMS.forEach((st, idx) => {
        const id = createSafeId(`item${idx}`);
        batch.set(doc(db, 'items', id), {
          ...st,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'public_items', id), {
          name: st.name,
          unit: st.unit,
          saleRate: st.saleRate,
          inStock: st.stock > 0,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'items/starter');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF5EE] pb-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F291A]">
              {editingId ? 'آئٹم کی تفصیل تبدیل کریں' : 'نیا سامان / اسٹاک شامل کریں'}
            </h2>
            <p className="text-xs text-[#5C7866]">
              خرید و سیل ریٹ اور موجودہ اسٹاک درج کریں
            </p>
          </div>
          {items.length === 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleAddStarterCatalog}
              className="min-h-[40px] px-3.5 py-2 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] whitespace-nowrap"
            >
              بنیادی 8 کریانہ آئٹمز شامل کریں
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">
              آئٹم کا نام <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: چینی، باسمتی چاول"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">پیکنگ / یونٹ</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full min-h-[42px] px-2.5 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            >
              {UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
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
            <label className="block text-xs font-semibold text-[#3D5A47]">سیل ریٹ</label>
            <input
              type="number"
              step="any"
              min="0"
              value={saleRate}
              onChange={(e) => setSaleRate(e.target.value)}
              placeholder="0"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">موجودہ اسٹاک</label>
            <input
              type="number"
              step="any"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="0"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">کم اسٹاک الرٹ حد</label>
            <input
              type="number"
              step="any"
              min="0"
              value={lowStockAlert}
              onChange={(e) => setLowStockAlert(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 py-2 bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] transition-colors inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'محفوظ ہو رہا ہے...' : editingId ? 'تبدیلیاں محفوظ کریں' : 'آئٹم شامل کریں'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[42px] px-4 py-2 bg-neutral-100 text-neutral-700 text-xs font-semibold rounded-xl hover:bg-neutral-200"
              >
                منسوخ
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="sm:col-span-2 lg:col-span-6 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}
        </form>
      </section>

      <section className="bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#ECF5EE] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0F291A]">اسٹاک فہرست ({filteredItems.length})</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyLowStock((v) => !v)}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                onlyLowStock
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-[#FAFDF9] border-[#C6E0CC] text-[#3D5A47]'
              }`}
            >
              صرف کم اسٹاک دکھائیں
            </button>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="آئٹم تلاش کریں..."
              className="w-48 sm:w-56 min-h-[40px] px-3 py-1.5 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Package className="w-8 h-8 mx-auto text-[#5C7866]" />
            <div className="text-xs text-[#5C7866]">کوئی آئٹم نہیں ملا۔</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#F6FAF6] border-b border-[#D5E6D8] text-[#3D5A47]">
                <tr>
                  <th className="py-3 px-4 font-bold">آئٹم کا نام</th>
                  <th className="py-3 px-3 font-bold">یونٹ</th>
                  <th className="py-3 px-3 font-bold">خرید ریٹ</th>
                  <th className="py-3 px-3 font-bold">سیل ریٹ</th>
                  <th className="py-3 px-3 font-bold">اسٹاک</th>
                  <th className="py-3 px-4 font-bold">اعمال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF5EE]">
                {filteredItems.map((item) => {
                  const isLow = item.stock <= item.lowStockAlert;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAFDF9]">
                      <td className="py-3 px-4 font-bold text-[#0F291A]">{item.name}</td>
                      <td className="py-3 px-3 text-[#4A6B55]">{item.unit}</td>
                      <td className="py-3 px-3 font-tabular">{formatNumber(item.purchaseRate)}</td>
                      <td className="py-3 px-3 font-tabular font-bold text-[#15803D]">
                        {formatNumber(item.saleRate)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 font-tabular font-bold ${
                            isLow ? 'text-amber-700' : 'text-[#112418]'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                          <span>{formatNumber(item.stock)}</span>
                          {isLow && <span className="font-sans text-[11px]">(کم اسٹاک)</span>}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#3D5A47] hover:bg-[#ECF5EE]"
                            aria-label="ترمیم کریں"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50"
                            aria-label="حذف کریں"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
