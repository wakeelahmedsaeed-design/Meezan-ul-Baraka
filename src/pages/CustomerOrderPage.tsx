import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { CheckCircle2, Plus, Send, ShoppingBasket, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { OrderItemRow, PublicItem } from '../types/store';
import {
  createSafeId,
  formatNumber,
  STORE_NAME_URDU,
  STORE_SUBTITLE_URDU,
} from '../utils/formatters';

interface SubmittedReceipt {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  orderItems: OrderItemRow[];
  notes: string;
}

const DUPLICATE_GUARD_KEY = 'meezan_last_order_guard';

export function CustomerOrderPage() {
  const [publicItems, setPublicItems] = useState<PublicItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [orderItems, setOrderItems] = useState<OrderItemRow[]>([{ name: '', weight: '' }]);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<SubmittedReceipt | null>(null);

  useEffect(() => {
    let active = true;
    async function loadSuggestions() {
      try {
        const q = query(
          collection(db, 'public_items'),
          orderBy('name'),
          limit(100),
        );
        const snap = await getDocs(q);
        if (!active) return;
        const rows: PublicItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data && typeof data.name === 'string' && data.inStock === true) {
            rows.push({
              id: docSnap.id,
              name: data.name,
              unit: String(data.unit || ''),
              saleRate: Number(data.saleRate || 0),
              inStock: Boolean(data.inStock),
            });
          }
        });
        setPublicItems(rows);
      } catch {
        // Non-blocking: customers can always type any item freely even if catalog is empty
      }
    }
    loadSuggestions();
    return () => {
      active = false;
    };
  }, []);

  const handleAddItemRow = () => {
    if (orderItems.length >= 25) return;
    setOrderItems((prev) => [...prev, { name: '', weight: '' }]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (orderItems.length <= 1) return;
    setOrderItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateItemRow = (index: number, field: keyof OrderItemRow, value: string) => {
    setOrderItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  };

  const handleQuickPickCatalogItem = (item: PublicItem) => {
    setOrderItems((prev) => {
      const emptyIdx = prev.findIndex((r) => !r.name.trim());
      const defaultWeight = `1 ${item.unit || 'کلو'}`;
      if (emptyIdx !== -1) {
        return prev.map((r, i) =>
          i === emptyIdx ? { name: item.name, weight: r.weight || defaultWeight } : r,
        );
      }
      if (prev.length >= 25) return prev;
      return [...prev, { name: item.name, weight: defaultWeight }];
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanPhone = customerPhone.trim();
    const cleanAddress = customerAddress.trim();
    const cleanName = customerName.trim();
    const cleanNotes = notes.trim();

    if (!cleanPhone || !/^[0-9+\-\s()]{7,24}$/.test(cleanPhone)) {
      setErrorMsg('براہِ کرم درست موبائل نمبر درج کریں (کم از کم 7 ہندسے)۔');
      return;
    }

    if (!cleanAddress || cleanAddress.length < 3) {
      setErrorMsg('براہِ کرم مکمل پتہ درج کریں تاکہ سامان باآسانی پہنچایا جا سکے۔');
      return;
    }

    const cleanedItems = orderItems
      .map((item) => ({
        name: item.name.trim().slice(0, 120),
        weight: item.weight.trim().slice(0, 60),
      }))
      .filter((item) => item.name.length > 0 || item.weight.length > 0);

    if (cleanedItems.length === 0) {
      setErrorMsg('براہِ کرم کم از کم ایک آئٹم کا نام اور وزن / مقدار درج کریں۔');
      return;
    }

    const hasIncompleteRow = cleanedItems.some((item) => !item.name || !item.weight);
    if (hasIncompleteRow) {
      setErrorMsg('ہر آئٹم کے ساتھ اس کا نام اور وزن / مقدار دونوں لازمی درج کریں۔');
      return;
    }

    // Duplicate prevention within 2 minutes for identical payload
    const signature = `${cleanPhone}|${cleanAddress}|${cleanedItems
      .map((i) => `${i.name}:${i.weight}`)
      .join(',')}`;
    try {
      const rawGuard = localStorage.getItem(DUPLICATE_GUARD_KEY);
      if (rawGuard) {
        const parsed = JSON.parse(rawGuard) as { sig: string; ts: number };
        if (parsed.sig === signature && Date.now() - parsed.ts < 120000) {
          setErrorMsg('یہی آرڈر ابھی ارسال کیا جا چکا ہے۔ نیا آرڈر بھیجنے کے لیے تفصیل تبدیل کریں۔');
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    setSubmitting(true);
    const orderId = createSafeId('ord');
    const orderNumber = `ORD-${String(Date.now()).slice(-6)}`;
    const submissionKey = createSafeId('sub');
    const itemsSummary = cleanedItems
      .map((item) => `${item.name} (${item.weight})`)
      .join('، ')
      .slice(0, 1200);

    try {
      await setDoc(doc(db, 'orders', orderId), {
        orderNumber,
        customerName: cleanName.slice(0, 80),
        customerPhone: cleanPhone.slice(0, 24),
        customerAddress: cleanAddress.slice(0, 300),
        orderItems: cleanedItems.slice(0, 25),
        itemsSummary,
        notes: cleanNotes.slice(0, 300),
        status: 'pending',
        convertedSaleId: '',
        submissionKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        localStorage.setItem(
          DUPLICATE_GUARD_KEY,
          JSON.stringify({ sig: signature, ts: Date.now() }),
        );
      } catch {
        // ignore
      }

      setSubmittedOrder({
        orderNumber,
        customerName: cleanName,
        customerPhone: cleanPhone,
        customerAddress: cleanAddress,
        orderItems: cleanedItems,
        notes: cleanNotes,
      });
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
      } catch {
        setErrorMsg('آرڈر محفوظ کرنے میں دشواری پیش آئی۔ براہِ کرم انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForNewOrder = () => {
    setSubmittedOrder(null);
    setOrderItems([{ name: '', weight: '' }]);
    setNotes('');
    setErrorMsg('');
  };

  return (
    <div className="min-h-screen bg-[#F6FAF6] text-[#112418] flex flex-col" dir="rtl">
      <header className="bg-white border-b border-[#D5E6D8]">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#ECF5EE] border border-[#C6E0CC] flex items-center justify-center text-[#15803D] shrink-0">
              <ShoppingBasket className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display-urdu text-xl sm:text-2xl font-bold text-[#0F291A] truncate">
                {STORE_NAME_URDU}
              </h1>
              <p className="text-xs sm:text-sm text-[#4A6B55] truncate">
                {STORE_SUBTITLE_URDU} · گھر بیٹھے فوری آرڈر بک کریں
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 sm:py-8">
        {submittedOrder ? (
          <section className="bg-white border border-[#C6E0CC] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="w-14 h-14 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-[#0F291A]">آپ کا آرڈر کامیابی سے موصول ہو گیا ہے</h2>
              <p className="text-sm text-[#4A6B55]">
                میزان البرکۃ کی جانب سے جلد آپ سے رابطہ کر کے سامان ڈیلیور کر دیا جائے گا۔
              </p>
            </div>

            <div className="bg-[#F6FAF6] border border-[#D5E6D8] rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[#4A6B55]">آرڈر نمبر:</span>
                <span className="font-tabular font-bold text-[#15803D]">
                  {submittedOrder.orderNumber}
                </span>
              </div>
              {submittedOrder.customerName && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#4A6B55]">نام:</span>
                  <span className="font-medium">{submittedOrder.customerName}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#4A6B55]">موبائل نمبر:</span>
                <span className="font-tabular">{submittedOrder.customerPhone}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#4A6B55]">پتہ:</span>
                <span className="text-left font-medium">{submittedOrder.customerAddress}</span>
              </div>
              <div className="border-t border-[#D5E6D8] pt-2.5 mt-2.5 space-y-1.5">
                <div className="text-xs font-semibold text-[#4A6B55]">آرڈر کی فہرست:</div>
                {submittedOrder.orderItems.map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="flex justify-between text-sm">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-[#3D5A47]">{item.weight}</span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetForNewOrder}
              className="w-full min-h-[48px] bg-[#15803D] text-white text-sm font-bold rounded-xl hover:bg-[#166534] transition-colors"
            >
              نیا آرڈر درج کریں
            </button>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            <section className="bg-white border border-[#D5E6D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="border-b border-[#ECF5EE] pb-3">
                <h2 className="text-lg font-bold text-[#0F291A]">خریدار کی معلومات</h2>
                <p className="text-xs text-[#5C7866] mt-0.5">
                  ستارہ (<span className="text-red-600">*</span>) والے خانے پُر کرنا لازمی ہے۔
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="customerPhone" className="block text-sm font-semibold text-[#112418]">
                    موبائل نمبر <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="customerPhone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="مثال: 0300-1234567"
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:border-[#15803D]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="customerName" className="block text-sm font-semibold text-[#112418]">
                    آپ کا نام (اختیاری)
                  </label>
                  <input
                    id="customerName"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="مثال: محمد احمد"
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:border-[#15803D]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="customerAddress" className="block text-sm font-semibold text-[#112418]">
                  مکمل پتہ (گھر / گلی / محلہ) <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="customerAddress"
                  rows={2}
                  required
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="اپنا مکمل پتہ اور قریبی مشہور جگہ لکھیں"
                  className="w-full px-3.5 py-2.5 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:border-[#15803D]"
                />
              </div>
            </section>

            <section className="bg-white border border-[#D5E6D8] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF5EE] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0F291A]">
                    سامان کی فہرست <span className="text-red-600">*</span>
                  </h2>
                  <p className="text-xs text-[#5C7866] mt-0.5">
                    ہر آئٹم کا نام اور مطلوبہ وزن یا مقدار درج کریں
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddItemRow}
                  className="min-h-[40px] px-3.5 py-2 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>مزید آئٹم شامل کریں</span>
                </button>
              </div>

              {publicItems.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#4A6B55]">
                    دستیاب اشیاء میں سے فوری انتخاب کریں:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {publicItems.slice(0, 12).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleQuickPickCatalogItem(item)}
                        className="px-3 py-1.5 bg-[#F6FAF6] border border-[#D5E6D8] rounded-lg text-xs text-[#112418] hover:bg-[#ECF5EE] hover:border-[#86EFAC] transition-colors whitespace-nowrap"
                      >
                        + {item.name}{' '}
                        {item.saleRate > 0 ? (
                          <span className="text-[#4A6B55]">
                            ({formatNumber(item.saleRate)}/{item.unit})
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <datalist id="store-items-datalist">
                {publicItems.map((item) => (
                  <option key={item.id} value={item.name} />
                ))}
              </datalist>

              <div className="space-y-3">
                {orderItems.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pb-3 border-b border-[#ECF5EE] last:border-b-0 last:pb-0"
                  >
                    <div className="sm:col-span-6 space-y-1">
                      <label className="block text-xs font-semibold text-[#3D5A47]">
                        آئٹم کا نام {idx + 1} <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        list="store-items-datalist"
                        required
                        value={row.name}
                        onChange={(e) => handleUpdateItemRow(idx, 'name', e.target.value)}
                        placeholder="مثال: چینی، آٹا، باسمتی چاول، تیل"
                        className="w-full min-h-[44px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                      />
                    </div>

                    <div className="sm:col-span-5 space-y-1">
                      <label className="block text-xs font-semibold text-[#3D5A47]">
                        وزن / مقدار <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={row.weight}
                        onChange={(e) => handleUpdateItemRow(idx, 'weight', e.target.value)}
                        placeholder="مثال: 2 کلو، 500 گرام، 1 پیکٹ"
                        className="w-full min-h-[44px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(idx)}
                        disabled={orderItems.length <= 1}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E5E7EB] text-neutral-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                        aria-label="آئٹم ہٹائیں"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 pt-2">
                <label htmlFor="orderNotes" className="block text-xs font-semibold text-[#3D5A47]">
                  کوئی خاص ہدایت یا وقت (اختیاری)
                </label>
                <input
                  id="orderNotes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="مثال: شام 5 بجے کے بعد بھیج دیں"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>
            </section>

            {errorMsg && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm font-medium"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] bg-[#15803D] text-white text-base font-bold rounded-xl hover:bg-[#166534] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Send className="w-5 h-5" />
              <span>{submitting ? 'آرڈر بھیجا جا رہا ہے...' : 'آرڈر بک کریں'}</span>
            </button>
          </form>
        )}
      </main>

      <footer className="py-4 text-center text-xs text-[#5C7866]">
        {STORE_NAME_URDU} — {STORE_SUBTITLE_URDU}
      </footer>
    </div>
  );
}
