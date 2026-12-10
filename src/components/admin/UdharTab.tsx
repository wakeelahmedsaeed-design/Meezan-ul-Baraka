import { MessageCircle, Plus, Trash2, Users } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { apiRequest, ApiError } from '../../lib/api';
import type { CustomerLedger, UdharEntry, UdharEntryType } from '../../types/store';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatNumber,
  getTodayDateStr,
  STORE_NAME_URDU,
} from '../../utils/formatters';

interface UdharTabProps {
  token: string;
  customers: CustomerLedger[];
  entries: UdharEntry[];
  onCustomersUpdated: (customers: CustomerLedger[]) => void;
  onUdharSaved: (payload: { customers: CustomerLedger[]; udharEntries: UdharEntry[] }) => void;
}

export function UdharTab({
  token,
  customers,
  entries,
  onCustomersUpdated,
  onUdharSaved,
}: UdharTabProps) {
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [addingCustomer, setAddingCustomer] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [entryType, setEntryType] = useState<UdharEntryType>('recovery');
  const [amount, setAmount] = useState('');
  const [dateStr, setDateStr] = useState(getTodayDateStr());
  const [note, setNote] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const totals = useMemo(() => {
    return customers.reduce(
      (acc, c) => ({
        udhar: acc.udhar + (Number(c.totalUdhar) || 0),
        recovery: acc.recovery + (Number(c.totalRecovery) || 0),
        balance: acc.balance + (Number(c.balance) || 0),
      }),
      { udhar: 0, recovery: 0, balance: 0 },
    );
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [customers, search]);

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId],
  );

  const activeCustomerEntries = useMemo(() => {
    if (!selectedCustomerId) return entries.slice(0, 30);
    return entries.filter((e) => e.customerId === selectedCustomerId);
  }, [entries, selectedCustomerId]);

  const handleAddCustomer = async (e: FormEvent) => {
    e.preventDefault();
    if (addingCustomer || !newName.trim()) return;
    setAddingCustomer(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ customer: CustomerLedger; customers: CustomerLedger[] }>(
        '/api/admin/customers',
        {
          method: 'POST',
          token,
          body: {
            name: newName.trim(),
            phone: newPhone.trim(),
            address: newAddress.trim(),
          },
        },
      );
      onCustomersUpdated(res.customers);
      setSelectedCustomerId(res.customer.id);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'کسٹمر شامل کرنے میں خرابی پیش آئی۔');
    } finally {
      setAddingCustomer(false);
    }
  };

  const handleAddEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (savingEntry || !selectedCustomerId) return;
    const amt = Number(amount) || 0;
    if (amt <= 0) return;

    setSavingEntry(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{
        customers: CustomerLedger[];
        udharEntries: UdharEntry[];
      }>('/api/admin/udhar', {
        method: 'POST',
        token,
        body: {
          customerId: selectedCustomerId,
          type: entryType,
          amount: amt,
          dateStr,
          note: note.trim(),
        },
      });
      onUdharSaved(res);
      setAmount('');
      setNote('');
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'اندراج محفوظ کرنے میں خرابی پیش آئی۔');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    try {
      const res = await apiRequest<{ customers: CustomerLedger[] }>(
        `/api/admin/customers/${encodeURIComponent(id)}`,
        { method: 'DELETE', token },
      );
      onCustomersUpdated(res.customers);
      if (selectedCustomerId === id) setSelectedCustomerId('');
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'حذف کرنے میں خرابی پیش آئی۔');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#D5E6D8] rounded-2xl p-4">
          <div className="text-xs text-[#5C7866]">کل اُدھار دیا گیا</div>
          <div className="font-tabular text-xl font-bold text-[#0F291A] mt-1">
            {formatCurrency(totals.udhar)}
          </div>
        </div>
        <div className="bg-white border border-[#D5E6D8] rounded-2xl p-4">
          <div className="text-xs text-[#5C7866]">کل وصولی</div>
          <div className="font-tabular text-xl font-bold text-[#15803D] mt-1">
            {formatCurrency(totals.recovery)}
          </div>
        </div>
        <div className="bg-white border border-[#D5E6D8] rounded-2xl p-4">
          <div className="text-xs text-[#5C7866]">کل بقایا وصول طلب</div>
          <div className="font-tabular text-xl font-bold text-amber-700 mt-1">
            {formatCurrency(totals.balance)}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-2.5 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-5 space-y-4">
          <h3 className="text-base font-bold text-[#0F291A]">نیا کسٹمر کھاتہ کھولیں</h3>
          <form onSubmit={handleAddCustomer} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="کسٹمر کا نام *"
              className="min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="موبائل نمبر"
              className="min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
            <input
              type="text"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="پتہ (اختیاری)"
              className="sm:col-span-2 min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
            <button
              type="submit"
              disabled={addingCustomer}
              className="sm:col-span-2 min-h-[42px] bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{addingCustomer ? 'محفوظ ہو رہا ہے...' : 'کسٹمر شامل کریں'}</span>
            </button>
          </form>
        </section>

        <section className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-5 space-y-4">
          <h3 className="text-base font-bold text-[#0F291A]">اُدھار یا وصولی درج کریں</h3>
          <form onSubmit={handleAddEntry} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              required
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="sm:col-span-2 min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            >
              <option value="">-- کسٹمر منتخب کریں --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (بقایا: {formatNumber(c.balance)} روپے)
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECF5EE] rounded-xl min-h-[42px]">
              <button
                type="button"
                onClick={() => setEntryType('recovery')}
                className={`text-xs font-bold rounded-lg transition-colors ${
                  entryType === 'recovery' ? 'bg-white text-[#15803D]' : 'text-[#3D5A47]'
                }`}
              >
                وصولی (Recovery)
              </button>
              <button
                type="button"
                onClick={() => setEntryType('udhar')}
                className={`text-xs font-bold rounded-lg transition-colors ${
                  entryType === 'udhar' ? 'bg-white text-amber-800' : 'text-[#3D5A47]'
                }`}
              >
                اُدھار (Credit)
              </button>
            </div>

            <input
              type="number"
              step="any"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="رقم (روپے) *"
              className="min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />

            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="تفصیل / نوٹ"
              className="min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />

            <button
              type="submit"
              disabled={savingEntry || !selectedCustomerId}
              className="sm:col-span-2 min-h-[42px] bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] disabled:opacity-50"
            >
              {savingEntry
                ? 'محفوظ ہو رہا ہے...'
                : entryType === 'recovery'
                  ? 'وصولی درج کریں'
                  : 'اُدھار درج کریں'}
            </button>
          </form>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#ECF5EE] flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#0F291A]">کسٹمرز ({filteredCustomers.length})</h3>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="نام یا فون تلاش کریں..."
              className="w-44 min-h-[38px] px-3 py-1 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            />
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Users className="w-8 h-8 mx-auto text-[#5C7866]" />
              <div className="text-xs text-[#5C7866]">کوئی کسٹمر درج نہیں ہے۔</div>
            </div>
          ) : (
            <div className="divide-y divide-[#ECF5EE] max-h-[460px] overflow-y-auto">
              {filteredCustomers.map((c) => {
                const isSelected = c.id === selectedCustomerId;
                const reminderText = `السلام علیکم ${c.name} صاحب، ${STORE_NAME_URDU} پر آپ کا بقایا اُدھار کھاتہ ${formatCurrency(c.balance)} ہے۔ شکریہ!`;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`p-4 cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                      isSelected ? 'bg-[#ECF5EE]' : 'hover:bg-[#FAFDF9]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0F291A] truncate">{c.name}</div>
                      <div className="text-xs text-[#5C7866] font-tabular">
                        {c.phone || 'فون درج نہیں'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-left">
                        <div className="text-xs text-[#5C7866]">بقایا</div>
                        <div
                          className={`font-tabular text-sm font-bold ${
                            c.balance > 0 ? 'text-amber-700' : 'text-[#15803D]'
                          }`}
                        >
                          {formatNumber(c.balance)}
                        </div>
                      </div>
                      {c.phone && (
                        <a
                          href={buildWhatsAppUrl(c.phone, reminderText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-white border border-[#C6E0CC] text-[#15803D] hover:bg-[#DCFCE7]"
                          title="واٹس ایپ یاددہانی"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomer(c.id);
                        }}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#ECF5EE] flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#0F291A]">
                {activeCustomer ? `${activeCustomer.name} — کھاتہ تفصیل` : 'حالیہ اُدھار و وصولی'}
              </h3>
              {activeCustomer && (
                <p className="text-xs text-[#5C7866]">
                  کل اُدھار: {formatNumber(activeCustomer.totalUdhar)} · وصولی:{' '}
                  {formatNumber(activeCustomer.totalRecovery)}
                </p>
              )}
            </div>
            {selectedCustomerId && (
              <button
                type="button"
                onClick={() => setSelectedCustomerId('')}
                className="text-xs font-semibold text-[#15803D] hover:underline"
              >
                تمام دکھائیں
              </button>
            )}
          </div>

          {activeCustomerEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#5C7866]">
              ابھی تک کوئی لین دین درج نہیں ہے۔
            </div>
          ) : (
            <div className="divide-y divide-[#ECF5EE] max-h-[460px] overflow-y-auto">
              {activeCustomerEntries.map((ent) => (
                <div key={ent.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-bold ${
                          ent.type === 'recovery' ? 'text-[#15803D]' : 'text-amber-700'
                        }`}
                      >
                        {ent.type === 'recovery' ? 'وصولی' : 'اُدھار'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-tabular text-[#5C7866]">{ent.dateStr}</span>
                    </div>
                    <div className="text-xs font-bold text-[#0F291A] mt-0.5">
                      {ent.customerName}
                    </div>
                    {ent.note && <div className="text-xs text-[#5C7866]">{ent.note}</div>}
                  </div>
                  <div
                    className={`font-tabular text-sm font-bold ${
                      ent.type === 'recovery' ? 'text-[#15803D]' : 'text-amber-700'
                    }`}
                  >
                    {ent.type === 'recovery' ? '+' : '-'} {formatNumber(ent.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
