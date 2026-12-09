import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  LogOut,
  Package,
  Receipt,
  ShoppingBag,
  Truck,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ExpensesTab } from '../components/admin/ExpensesTab';
import { ItemsTab } from '../components/admin/ItemsTab';
import { OrdersTab } from '../components/admin/OrdersTab';
import { PurchasesTab } from '../components/admin/PurchasesTab';
import { SalesTab } from '../components/admin/SalesTab';
import { UdharTab } from '../components/admin/UdharTab';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AdminTab,
  CustomerLedger,
  CustomerOrder,
  DateFilterPreset,
  ExpenseRecord,
  InventoryItem,
  PurchaseRecord,
  ReceiptData,
  SaleRecord,
  UdharEntry,
} from '../types/store';
import {
  formatCurrency,
  formatNumber,
  getTodayDateStr,
  isDateInRange,
  STORE_NAME_URDU,
} from '../utils/formatters';
import { AdminLoginScreen } from './AdminLoginScreen';

const OWNER_ADMIN_EMAIL = 'wakeelahmedsaeed@gmail.com';

export function AdminDashboard() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('month');
  const [customStart, setCustomStart] = useState(getTodayDateStr());
  const [customEnd, setCustomEnd] = useState(getTodayDateStr());
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerLedger[]>([]);
  const [udharEntries, setUdharEntries] = useState<UdharEntry[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const verifyUserStatus = async (nextUser: User | null) => {
    setUser(nextUser);
    setUnauthorizedEmail(null);

    if (!nextUser || !nextUser.emailVerified) {
      setIsAdminVerified(false);
      setAuthReady(true);
      return;
    }

    if (nextUser.email === OWNER_ADMIN_EMAIL) {
      setIsAdminVerified(true);
      setAuthReady(true);
      return;
    }

    try {
      const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
      if (adminSnap.exists()) {
        setIsAdminVerified(true);
      } else {
        setIsAdminVerified(false);
        setUnauthorizedEmail(nextUser.email || 'نامعلوم آئی ڈی');
      }
    } catch {
      setIsAdminVerified(false);
      setUnauthorizedEmail(nextUser.email || 'نامعلوم آئی ڈی');
    } finally {
      setAuthReady(true);
    }
  };

  const handleRefreshAuth = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await verifyUserStatus(auth.currentUser);
  };

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      void verifyUserStatus(nextUser);
    });
    return unsub;
  }, []);

  // Firestore Live Listeners (strictly gated on authReady && isAdminVerified)
  useEffect(() => {
    if (!authReady || !isAdminVerified) return;

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CustomerOrder, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'items'), orderBy('name'), limit(250)),
      (snap) => {
        setItems(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<InventoryItem, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'items'),
    );

    const unsubSales = onSnapshot(
      query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setSales(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SaleRecord, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sales'),
    );

    const unsubPurchases = onSnapshot(
      query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setPurchases(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PurchaseRecord, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'purchases'),
    );

    const unsubCustomers = onSnapshot(
      query(collection(db, 'customers'), orderBy('name'), limit(200)),
      (snap) => {
        setCustomers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CustomerLedger, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'customers'),
    );

    const unsubUdhar = onSnapshot(
      query(collection(db, 'udhar_entries'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setUdharEntries(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UdharEntry, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'udhar_entries'),
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, 'expenses'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setExpenses(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ExpenseRecord, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'expenses'),
    );

    return () => {
      unsubOrders();
      unsubItems();
      unsubSales();
      unsubPurchases();
      unsubCustomers();
      unsubUdhar();
      unsubExpenses();
    };
  }, [authReady, isAdminVerified]);

  const metrics = useMemo(() => {
    const filteredSales = sales.filter((s) =>
      isDateInRange(s.dateStr, datePreset, customStart, customEnd),
    );
    const filteredPurchases = purchases.filter((p) =>
      isDateInRange(p.dateStr, datePreset, customStart, customEnd),
    );
    const filteredExpenses = expenses.filter((e) =>
      isDateInRange(e.dateStr, datePreset, customStart, customEnd),
    );

    const totalSales = filteredSales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);
    const cashSales = filteredSales
      .filter((s) => s.paymentType === 'cash')
      .reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);
    const udharSales = filteredSales
      .filter((s) => s.paymentType === 'udhar')
      .reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);

    const totalPurchases = filteredPurchases.reduce(
      (sum, p) => sum + (Number(p.totalAmount) || 0),
      0,
    );
    const totalExpenses = filteredExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0,
    );

    // Simple Profit Formula: کل سیل - (کل خرید + کل اخراجات)
    const netProfit = totalSales - (totalPurchases + totalExpenses);
    const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
    const totalReceivableUdhar = customers.reduce((sum, c) => sum + (Number(c.balance) || 0), 0);
    const lowStockCount = items.filter((i) => i.stock <= i.lowStockAlert).length;

    return {
      totalSales,
      cashSales,
      udharSales,
      totalPurchases,
      totalExpenses,
      netProfit,
      pendingOrdersCount,
      totalReceivableUdhar,
      lowStockCount,
      salesCount: filteredSales.length,
    };
  }, [sales, purchases, expenses, orders, customers, items, datePreset, customStart, customEnd]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6FAF6] flex items-center justify-center p-4" dir="rtl">
        <div className="text-sm font-semibold text-[#3D5A47]">لوڈ ہو رہا ہے...</div>
      </div>
    );
  }

  if (!user || !isAdminVerified) {
    return (
      <AdminLoginScreen
        currentUser={user}
        unauthorizedEmail={unauthorizedEmail}
        onRefreshAuth={handleRefreshAuth}
      />
    );
  }

  const desktopTabs: Array<{ id: AdminTab; label: string; count?: number }> = [
    { id: 'dashboard', label: 'خلاصہ و منافع' },
    { id: 'orders', label: 'آرڈرز', count: metrics.pendingOrdersCount },
    { id: 'sales', label: 'سیل' },
    { id: 'items', label: 'سامان' },
    { id: 'purchases', label: 'خرید' },
    { id: 'udhar', label: 'اُدھار کھاتہ' },
    { id: 'expenses', label: 'اخراجات' },
  ];

  const showDateFilter =
    activeTab === 'dashboard' ||
    activeTab === 'orders' ||
    activeTab === 'sales' ||
    activeTab === 'purchases' ||
    activeTab === 'expenses';

  return (
    <div className="min-h-screen bg-[#F6FAF6] text-[#112418] pb-20 md:pb-8" dir="rtl">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D5E6D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <span className="font-display-urdu text-lg sm:text-xl font-bold text-[#0F291A] whitespace-nowrap shrink-0">
            {STORE_NAME_URDU}
          </span>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-[#3D5A47]">
            {desktopTabs.slice(0, 5).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'border-[#15803D] text-[#15803D] font-bold'
                    : 'border-transparent hover:text-[#0F291A]'
                }`}
              >
                {t.label}
                {typeof t.count === 'number' && t.count > 0 ? ` (${t.count})` : ''}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[38px] px-3.5 py-1.5 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>سائن آؤٹ</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Workspace Toolbar: Complete Tab Switcher + Date Filter */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-[#D5E6D8] rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-1">
            {desktopTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#F6FAF6] text-[#3D5A47] hover:bg-[#ECF5EE]'
                }`}
              >
                {t.label}
                {typeof t.count === 'number' && t.count > 0 ? ` · ${t.count}` : ''}
              </button>
            ))}
          </div>

          {showDateFilter && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#5C7866] shrink-0 hidden sm:block" />
              {(
                [
                  ['today', 'آج'],
                  ['week', '7 دن'],
                  ['month', 'اس ماہ'],
                  ['all', 'تمام'],
                  ['custom', 'مخصوص تاریخ'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDatePreset(preset)}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    datePreset === preset
                      ? 'bg-[#ECF5EE] text-[#15803D] border border-[#86EFAC] font-bold'
                      : 'text-[#4A6B55] hover:bg-[#F6FAF6]'
                  }`}
                >
                  {label}
                </button>
              ))}

              {datePreset === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="px-2 py-1 bg-[#FAFDF9] border border-[#C6E0CC] rounded-lg text-xs font-tabular"
                  />
                  <span className="text-xs text-[#5C7866]">تا</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="px-2 py-1 bg-[#FAFDF9] border border-[#C6E0CC] rounded-lg text-xs font-tabular"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active View Content */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Simple Profit Formula Highlight */}
            <section className="bg-white border border-[#D5E6D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF5EE] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0F291A]">سادہ منافع اور کاروباری خلاصہ</h2>
                  <p className="text-xs text-[#5C7866]">
                    حساب کا فارمولا: کل سیل − (کل خرید + کل اخراجات) = خالص منافع
                  </p>
                </div>
                <div className="text-xs font-semibold text-[#4A6B55]">
                  بلز کی تعداد: <span className="font-tabular">{metrics.salesCount}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#F6FAF6] border border-[#D5E6D8] rounded-2xl p-4 space-y-1">
                  <div className="text-xs font-semibold text-[#4A6B55]">کل سیل</div>
                  <div className="font-tabular text-2xl font-bold text-[#15803D]">
                    {formatCurrency(metrics.totalSales)}
                  </div>
                  <div className="text-[11px] text-[#5C7866]">
                    نقد: {formatNumber(metrics.cashSales)} · اُدھار: {formatNumber(metrics.udharSales)}
                  </div>
                </div>

                <div className="bg-[#F6FAF6] border border-[#D5E6D8] rounded-2xl p-4 space-y-1">
                  <div className="text-xs font-semibold text-[#4A6B55]">کل خرید</div>
                  <div className="font-tabular text-2xl font-bold text-[#0F291A]">
                    {formatCurrency(metrics.totalPurchases)}
                  </div>
                  <div className="text-[11px] text-[#5C7866]">ہول سیل و اسٹاک خریداری</div>
                </div>

                <div className="bg-[#F6FAF6] border border-[#D5E6D8] rounded-2xl p-4 space-y-1">
                  <div className="text-xs font-semibold text-[#4A6B55]">کل اخراجات</div>
                  <div className="font-tabular text-2xl font-bold text-[#0F291A]">
                    {formatCurrency(metrics.totalExpenses)}
                  </div>
                  <div className="text-[11px] text-[#5C7866]">دکان کے متفرق اخراجات</div>
                </div>

                <div
                  className={`border rounded-2xl p-4 space-y-1 ${
                    metrics.netProfit >= 0
                      ? 'bg-[#ECF5EE] border-[#86EFAC]'
                      : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="text-xs font-bold text-[#112418]">
                    {metrics.netProfit >= 0 ? 'خالص منافع' : 'خالص نقصان'}
                  </div>
                  <div
                    className={`font-tabular text-2xl font-bold ${
                      metrics.netProfit >= 0 ? 'text-[#15803D]' : 'text-red-700'
                    }`}
                  >
                    {formatCurrency(metrics.netProfit)}
                  </div>
                  <div className="text-[11px] text-[#3D5A47]">
                    {metrics.netProfit >= 0 ? 'منافع بخش صورتحال' : 'اخراجات/خرید سیل سے زیادہ ہیں'}
                  </div>
                </div>
              </div>
            </section>

            {/* Operational Action Cards */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="text-right bg-white border border-[#D5E6D8] rounded-2xl p-5 hover:border-[#86EFAC] transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#4A6B55]">زیر التواء آن لائن آرڈرز</span>
                  <ShoppingBag className="w-5 h-5 text-[#15803D]" />
                </div>
                <div className="font-tabular text-2xl font-bold text-[#0F291A]">
                  {metrics.pendingOrdersCount}
                </div>
                <div className="text-xs text-[#15803D] font-semibold">
                  آرڈرز دیکھیں اور 1 کلک میں سیل بنائیں
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('udhar')}
                className="text-right bg-white border border-[#D5E6D8] rounded-2xl p-5 hover:border-[#86EFAC] transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#4A6B55]">کل بقایا اُدھار</span>
                  <BookOpen className="w-5 h-5 text-amber-700" />
                </div>
                <div className="font-tabular text-2xl font-bold text-amber-700">
                  {formatCurrency(metrics.totalReceivableUdhar)}
                </div>
                <div className="text-xs text-[#3D5A47] font-semibold">
                  اُدھار و وصولی کھاتہ کھولیں
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('items')}
                className="text-right bg-white border border-[#D5E6D8] rounded-2xl p-5 hover:border-[#86EFAC] transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#4A6B55]">کم اسٹاک آئٹمز</span>
                  <AlertTriangle className="w-5 h-5 text-amber-700" />
                </div>
                <div className="font-tabular text-2xl font-bold text-[#0F291A]">
                  {metrics.lowStockCount}
                </div>
                <div className="text-xs text-[#3D5A47] font-semibold">
                  کل رجسٹرڈ آئٹمز: {items.length}
                </div>
              </button>
            </section>

            {/* Quick Actions */}
            <section className="bg-white border border-[#D5E6D8] rounded-2xl p-5">
              <h3 className="text-sm font-bold text-[#0F291A] mb-3">فوری اندراج</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('sales')}
                  className="min-h-[46px] px-4 py-2.5 bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] flex items-center justify-center gap-2"
                >
                  <Receipt className="w-4 h-4" />
                  <span>نیا سیل بل</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('purchases')}
                  className="min-h-[46px] px-4 py-2.5 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] flex items-center justify-center gap-2"
                >
                  <Truck className="w-4 h-4" />
                  <span>نئی خرید</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('udhar')}
                  className="min-h-[46px] px-4 py-2.5 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] flex items-center justify-center gap-2"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>اُدھار / وصولی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('expenses')}
                  className="min-h-[46px] px-4 py-2.5 bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] flex items-center justify-center gap-2"
                >
                  <Wallet className="w-4 h-4" />
                  <span>نیا خرچ</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'orders' && (
          <OrdersTab
            orders={orders}
            inventoryItems={items}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
            onShowReceipt={setActiveReceipt}
            onOrderConverted={() => {}}
          />
        )}

        {activeTab === 'sales' && (
          <SalesTab
            sales={sales}
            inventoryItems={items}
            customers={customers}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
            onShowReceipt={setActiveReceipt}
          />
        )}

        {activeTab === 'items' && <ItemsTab items={items} />}

        {activeTab === 'purchases' && (
          <PurchasesTab
            purchases={purchases}
            inventoryItems={items}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
          />
        )}

        {activeTab === 'udhar' && <UdharTab customers={customers} entries={udharEntries} />}

        {activeTab === 'expenses' && (
          <ExpensesTab
            expenses={expenses}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (5 Thumb-Zone Destinations, <= 15% Sticky Cap) */}
      <nav
        aria-label="ایڈمن نیویگیشن"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#D5E6D8]"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {(
            [
              { id: 'dashboard', label: 'خلاصہ', icon: BarChart3 },
              {
                id: 'orders',
                label:
                  metrics.pendingOrdersCount > 0
                    ? `آرڈرز (${metrics.pendingOrdersCount})`
                    : 'آرڈرز',
                icon: ShoppingBag,
              },
              { id: 'sales', label: 'سیل', icon: Receipt },
              { id: 'items', label: 'سامان', icon: Package },
              { id: 'udhar', label: 'کھاتہ', icon: BookOpen },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                  isActive ? 'text-[#15803D]' : 'text-[#5C7866]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[68px]">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ThermalReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
