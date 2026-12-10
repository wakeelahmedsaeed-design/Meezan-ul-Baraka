import { Plus, Trash2, Wallet } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { apiRequest, ApiError } from '../../lib/api';
import type { DateFilterPreset, ExpenseRecord } from '../../types/store';
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  getTodayDateStr,
  isDateInRange,
} from '../../utils/formatters';

interface ExpensesTabProps {
  token: string;
  expenses: ExpenseRecord[];
  datePreset: DateFilterPreset;
  customStart: string;
  customEnd: string;
  onExpensesUpdated: (expenses: ExpenseRecord[]) => void;
}

export function ExpensesTab({
  token,
  expenses,
  datePreset,
  customStart,
  customEnd,
  onExpensesUpdated,
}: ExpensesTabProps) {
  const [dateStr, setDateStr] = useState(getTodayDateStr());
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((ex) =>
        isDateInRange(ex.dateStr, datePreset, customStart, customEnd),
      ),
    [expenses, datePreset, customStart, customEnd],
  );

  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((s, ex) => s + (Number(ex.amount) || 0), 0),
    [filteredExpenses],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const amt = Number(amount) || 0;
    if (amt <= 0) return;

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ expenses: ExpenseRecord[] }>('/api/admin/expenses', {
        method: 'POST',
        token,
        body: {
          dateStr,
          category,
          description: description.trim(),
          amount: amt,
        },
      });
      onExpensesUpdated(res.expenses);
      setDescription('');
      setAmount('');
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'خرچ محفوظ کرنے میں خرابی پیش آئی۔');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiRequest<{ expenses: ExpenseRecord[] }>(
        `/api/admin/expenses/${encodeURIComponent(id)}`,
        { method: 'DELETE', token },
      );
      onExpensesUpdated(res.expenses);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'حذف کرنے میں خرابی پیش آئی۔');
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#D5E6D8] rounded-2xl p-4 sm:p-6">
        <div className="border-b border-[#ECF5EE] pb-3 mb-4">
          <h2 className="text-lg font-bold text-[#0F291A]">نیا خرچ درج کریں</h2>
          <p className="text-xs text-[#5C7866]">
            دکان کے روزمرہ یا ماہانہ اخراجات (بجلی بل، کرایہ، ٹرانسپورٹ، متفرق)
          </p>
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
            <label className="block text-xs font-semibold text-[#3D5A47]">خرچ کی قسم</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">
              رقم (روپے) <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-[42px] px-3 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-xs font-tabular"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#3D5A47]">تفصیل (اختیاری)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="مثال: رکشہ کرایہ / بل"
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
              <span>{saving ? 'محفوظ ہو رہا ہے...' : 'خرچ محفوظ کریں'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#ECF5EE] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0F291A]">
            اخراجات کی فہرست ({filteredExpenses.length})
          </h3>
          <div className="text-xs text-[#3D5A47]">
            کل اخراجات:{' '}
            <span className="font-tabular font-bold text-red-700">
              {formatCurrency(totalExpenses)}
            </span>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Wallet className="w-8 h-8 mx-auto text-[#5C7866]" />
            <div className="text-xs text-[#5C7866]">اس تاریخ میں کوئی خرچ درج نہیں ہے۔</div>
          </div>
        ) : (
          <div className="divide-y divide-[#ECF5EE]">
            {filteredExpenses.map((ex) => (
              <div key={ex.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#5C7866] font-tabular">{ex.dateStr}</div>
                  <div className="text-sm font-bold text-[#0F291A]">{ex.category}</div>
                  {ex.description && (
                    <div className="text-xs text-[#4A6B55]">{ex.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="font-tabular text-sm font-bold text-red-700">
                    {formatCurrency(ex.amount)}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(ex.id)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50"
                    aria-label="حذف"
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
