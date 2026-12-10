import express, { type NextFunction, type Request, type Response } from 'express';
import {
  createSafeId,
  createSessionToken,
  getStorageMode,
  hashPassword,
  hashToken,
  readStore,
  safeEqualStrings,
  verifyPasswordHash,
  verifyStatelessToken,
  writeStore,
  type StoreCustomerOrder,
  type StoreInventoryItem,
  type StoreSaleLineItem,
} from './store.ts';

interface AuthedRequest extends Request {
  adminId?: string;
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

function getEnvAdminConfig(): { adminId: string; password: string } | null {
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const adminId = (process.env.ADMIN_ID || 'admin').trim();
  return { adminId, password };
}

function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidDateStr(d: unknown): d is string {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'لاگ ان درکار ہے۔' });
    return;
  }
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    res.status(401).json({ error: 'لاگ ان ٹوکن درست نہیں ہے۔' });
    return;
  }

  const verifiedAdminId = verifyStatelessToken(rawToken);
  if (verifiedAdminId) {
    req.adminId = verifiedAdminId;
    next();
    return;
  }

  try {
    const store = await readStore();
    const tokenHash = hashToken(rawToken);
    const now = Date.now();
    const session = store.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now);
    if (!session) {
      res.status(401).json({ error: 'سیشن ختم ہو چکا ہے، دوبارہ لاگ ان کریں۔' });
      return;
    }
    req.adminId = session.adminId;
    next();
  } catch (err) {
    next(err);
  }
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storageMode: getStorageMode() });
  });

  // --- Auth Routes ---

  app.get('/api/auth/status', async (_req, res, next) => {
    try {
      const store = await readStore();
      const envAdmin = getEnvAdminConfig();
      res.json({
        hasConfiguredEnvPassword: Boolean(envAdmin),
        hasClaimedAdmin: Boolean(store.adminCreds),
        storageMode: getStorageMode(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/setup', async (req, res, next) => {
    try {
      const envAdmin = getEnvAdminConfig();
      if (envAdmin) {
        res.status(403).json({
          error: 'ایڈمن آئی ڈی اور پاس ورڈ پہلے ہی سرور سیٹنگز میں مقرر ہیں۔',
        });
        return;
      }

      const store = await readStore();
      if (store.adminCreds) {
        res.status(403).json({
          error: 'ایڈمن اکاؤنٹ پہلے ہی سیٹ کیا جا چکا ہے۔ براہِ کرم لاگ ان کریں۔',
        });
        return;
      }

      const adminId = typeof req.body?.adminId === 'string' ? req.body.adminId.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (adminId.length < 3 || adminId.length > 100) {
        res.status(400).json({ error: 'ایڈمن آئی ڈی کم از کم 3 حروف کی ہونی چاہیے۔' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'پاس ورڈ کم از کم 6 حروف یا ہندسوں کا ہونا چاہیے۔' });
        return;
      }

      const nowIso = new Date().toISOString();
      store.adminCreds = {
        adminId,
        passwordHash: hashPassword(password),
        updatedAt: nowIso,
      };
      const session = createSessionToken(adminId);
      store.sessions.push(session.record);
      await writeStore(store);

      res.status(201).json({
        token: session.rawToken,
        adminId,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const adminId = typeof req.body?.adminId === 'string' ? req.body.adminId.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!adminId || !password) {
        res.status(400).json({ error: 'ایڈمن آئی ڈی اور پاس ورڈ دونوں درج کریں۔' });
        return;
      }

      const store = await readStore();
      const envAdmin = getEnvAdminConfig();

      if (envAdmin) {
        const idOk = safeEqualStrings(adminId.toLowerCase(), envAdmin.adminId.toLowerCase());
        const pwOk = safeEqualStrings(password, envAdmin.password);
        if (!idOk || !pwOk) {
          res.status(401).json({ error: 'ایڈمن آئی ڈی یا پاس ورڈ غلط ہے۔' });
          return;
        }
        const session = createSessionToken(envAdmin.adminId);
        store.sessions.push(session.record);
        await writeStore(store);
        res.json({
          token: session.rawToken,
          adminId: envAdmin.adminId,
          storageMode: getStorageMode(),
        });
        return;
      }

      if (!store.adminCreds) {
        res.status(400).json({
          error: 'ابھی ایڈمن پاس ورڈ سیٹ نہیں کیا گیا۔ براہِ کرم نیا پاس ورڈ سیٹ کریں۔',
        });
        return;
      }

      const idMatch = safeEqualStrings(
        adminId.toLowerCase(),
        store.adminCreds.adminId.toLowerCase(),
      );
      const pwMatch = verifyPasswordHash(password, store.adminCreds.passwordHash);
      if (!idMatch || !pwMatch) {
        res.status(401).json({ error: 'ایڈمن آئی ڈی یا پاس ورڈ غلط ہے۔' });
        return;
      }

      const session = createSessionToken(store.adminCreds.adminId);
      store.sessions.push(session.record);
      await writeStore(store);
      res.json({
        token: session.rawToken,
        adminId: store.adminCreds.adminId,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', requireAdmin, async (req: AuthedRequest, res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      const rawToken = authHeader.slice(7).trim();
      const tokenHash = hashToken(rawToken);
      const store = await readStore();
      store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
      await writeStore(store);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/change-password', requireAdmin, async (req: AuthedRequest, res, next) => {
    try {
      if (getEnvAdminConfig()) {
        res.status(400).json({
          error: 'آئی ڈی اور پاس ورڈ Environment Variables میں سیٹ ہیں، انہیں وہاں سے تبدیل کریں۔',
        });
        return;
      }
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newAdminId =
        typeof req.body?.newAdminId === 'string' ? req.body.newAdminId.trim() : '';
      const newPassword =
        typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      const store = await readStore();
      if (!store.adminCreds || !verifyPasswordHash(currentPassword, store.adminCreds.passwordHash)) {
        res.status(401).json({ error: 'موجودہ پاس ورڈ غلط ہے۔' });
        return;
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'نیا پاس ورڈ کم از کم 6 حروف کا ہونا چاہیے۔' });
        return;
      }

      const nextId = newAdminId.length >= 3 ? newAdminId.slice(0, 100) : store.adminCreds.adminId;
      store.adminCreds = {
        adminId: nextId,
        passwordHash: hashPassword(newPassword),
        updatedAt: new Date().toISOString(),
      };
      await writeStore(store);
      res.json({ ok: true, adminId: nextId });
    } catch (err) {
      next(err);
    }
  });

  // --- Public Customer Routes (No Login Required, Zero PII Returned) ---

  app.get('/api/public-items', async (_req, res, next) => {
    try {
      const store = await readStore();
      const catalog = store.items
        .filter((it) => it.stock > 0)
        .map((it) => ({
          id: it.id,
          name: it.name,
          unit: it.unit,
          saleRate: it.saleRate,
          inStock: it.stock > 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      res.json({ items: catalog });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders', async (req, res, next) => {
    try {
      const body = req.body ?? {};
      const customerName =
        typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 80) : '';
      const customerPhone =
        typeof body.customerPhone === 'string' ? body.customerPhone.trim().slice(0, 24) : '';
      const customerAddress =
        typeof body.customerAddress === 'string' ? body.customerAddress.trim().slice(0, 300) : '';
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';
      const submissionKey =
        typeof body.submissionKey === 'string' ? body.submissionKey.trim().slice(0, 80) : '';

      if (!customerPhone || !/^[0-9+\-\s()]{7,24}$/.test(customerPhone)) {
        res.status(400).json({ error: 'براہِ کرم درست موبائل نمبر درج کریں۔' });
        return;
      }
      if (!customerAddress || customerAddress.length < 3) {
        res.status(400).json({ error: 'براہِ کرم مکمل پتہ درج کریں۔' });
        return;
      }

      const rawItems = Array.isArray(body.orderItems) ? body.orderItems : [];
      const orderItems = rawItems
        .slice(0, 25)
        .map((row: unknown) => {
          const r = row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
          return {
            name: typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '',
            weight: typeof r.weight === 'string' ? r.weight.trim().slice(0, 60) : '',
          };
        })
        .filter((r: { name: string; weight: string }) => r.name.length > 0 && r.weight.length > 0);

      if (orderItems.length === 0) {
        res.status(400).json({ error: 'کم از کم ایک آئٹم کا نام اور وزن درج کریں۔' });
        return;
      }

      const store = await readStore();
      if (submissionKey) {
        const existing = store.orders.find((o) => o.submissionKey === submissionKey);
        if (existing) {
          res.status(200).json({ order: existing });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const newOrder: StoreCustomerOrder = {
        id: createSafeId('ord'),
        orderNumber: `ORD-${String(Date.now()).slice(-6)}`,
        customerName,
        customerPhone,
        customerAddress,
        orderItems,
        itemsSummary: orderItems.map((i: { name: string; weight: string }) => `${i.name} (${i.weight})`).join('، ').slice(0, 1200),
        notes,
        status: 'pending',
        convertedSaleId: '',
        submissionKey: submissionKey || createSafeId('sub'),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.orders.unshift(newOrder);
      await writeStore(store);

      res.status(201).json({ order: newOrder });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Protected Routes ---

  app.get('/api/admin/bootstrap', requireAdmin, async (req: AuthedRequest, res, next) => {
    try {
      const store = await readStore();
      res.json({
        adminId: req.adminId,
        storageMode: getStorageMode(),
        hasEnvAdmin: Boolean(getEnvAdminConfig()),
        orders: store.orders,
        items: store.items,
        sales: store.sales,
        purchases: store.purchases,
        customers: store.customers,
        udharEntries: store.udharEntries,
        expenses: store.expenses,
      });
    } catch (err) {
      next(err);
    }
  });

  // Items CRUD
  app.post('/api/admin/items', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const name = typeof b.name === 'string' ? b.name.trim().slice(0, 120) : '';
      const unit = typeof b.unit === 'string' ? b.unit.trim().slice(0, 30) : 'کلو';
      const purchaseRate = Math.max(0, Number(b.purchaseRate) || 0);
      const saleRate = Math.max(0, Number(b.saleRate) || 0);
      const stock = Number(b.stock) || 0;
      const lowStockAlert = Math.max(0, Number(b.lowStockAlert) || 0);
      const editId = typeof b.id === 'string' && b.id.trim() ? b.id.trim() : null;

      if (!name) {
        res.status(400).json({ error: 'آئٹم کا نام لازمی ہے۔' });
        return;
      }

      const store = await readStore();
      const nowIso = new Date().toISOString();

      if (editId) {
        const idx = store.items.findIndex((i) => i.id === editId);
        if (idx === -1) {
          res.status(404).json({ error: 'آئٹم نہیں ملا۔' });
          return;
        }
        store.items[idx] = {
          ...store.items[idx],
          name,
          unit,
          purchaseRate,
          saleRate,
          stock,
          lowStockAlert,
          updatedAt: nowIso,
        };
      } else {
        const newItem: StoreInventoryItem = {
          id: createSafeId('item'),
          name,
          unit,
          purchaseRate,
          saleRate,
          stock,
          lowStockAlert,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.items.push(newItem);
      }

      store.items.sort((a, b2) => a.name.localeCompare(b2.name));
      await writeStore(store);
      res.json({ items: store.items });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/items/starter', requireAdmin, async (_req, res, next) => {
    try {
      const store = await readStore();
      if (store.items.length > 0) {
        res.json({ items: store.items });
        return;
      }
      const nowIso = new Date().toISOString();
      store.items = STARTER_ITEMS.map((st, idx) => ({
        id: createSafeId(`item${idx}`),
        ...st,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
      await writeStore(store);
      res.json({ items: store.items });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/items/:id', requireAdmin, async (req, res, next) => {
    try {
      const store = await readStore();
      store.items = store.items.filter((i) => i.id !== req.params.id);
      await writeStore(store);
      res.json({ items: store.items });
    } catch (err) {
      next(err);
    }
  });

  // Orders Status & 1-Click Conversion
  app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res, next) => {
    try {
      const status = req.body?.status;
      if (!['pending', 'delivered', 'cancelled'].includes(status)) {
        res.status(400).json({ error: 'غلط اسٹیٹس۔' });
        return;
      }
      const store = await readStore();
      const order = store.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'آرڈر نہیں ملا۔' });
        return;
      }
      if (order.status === 'converted' || order.convertedSaleId) {
        res.status(409).json({ error: 'سیل میں تبدیل شدہ آرڈر کا اسٹیٹس نہیں بدلا جا سکتا۔' });
        return;
      }
      order.status = status;
      order.updatedAt = new Date().toISOString();
      await writeStore(store);
      res.json({ orders: store.orders });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/orders/:id/convert', requireAdmin, async (req, res, next) => {
    try {
      const store = await readStore();
      const order = store.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'آرڈر نہیں ملا۔' });
        return;
      }
      if (order.status === 'converted' || order.convertedSaleId) {
        res.status(409).json({
          error: 'یہ آرڈر پہلے ہی سیل میں تبدیل ہو چکا ہے (ڈپلیکیٹ سے بچاؤ)۔',
        });
        return;
      }

      const rawLines = Array.isArray(req.body?.lineItems) ? req.body.lineItems : [];
      const lineItems: StoreSaleLineItem[] = rawLines
        .slice(0, 50)
        .map((l: unknown) => {
          const r = l && typeof l === 'object' ? (l as Record<string, unknown>) : {};
          const qty = Math.max(0.01, Number(r.quantity) || 1);
          const rate = Math.max(0, Number(r.rate) || 0);
          return {
            itemId: typeof r.itemId === 'string' ? r.itemId : '',
            name: typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '',
            unit: typeof r.unit === 'string' ? r.unit.trim().slice(0, 30) : 'عدد',
            quantity: qty,
            rate,
            total: Math.round(qty * rate * 100) / 100,
          };
        })
        .filter((l: StoreSaleLineItem) => l.name.length > 0);

      if (lineItems.length === 0) {
        res.status(400).json({ error: 'سیل آئٹمز خالی ہیں۔' });
        return;
      }

      const nowIso = new Date().toISOString();
      const saleId = createSafeId('sale');
      const billNumber = `BILL-${String(Date.now()).slice(-6)}`;
      const dateStr = getTodayDateStr();
      const totalAmount =
        Math.round(lineItems.reduce((s, l) => s + l.total, 0) * 100) / 100;

      const newSale = {
        id: saleId,
        billNumber,
        dateStr,
        customerId: '',
        customerName: order.customerName || 'واک ان / آن لائن کسٹمر',
        customerPhone: order.customerPhone,
        paymentType: 'cash' as const,
        totalAmount,
        paidAmount: totalAmount,
        lineItems,
        sourceOrderId: order.id,
        notes: `آن لائن آرڈر ${order.orderNumber} سے کنورٹ شدہ`,
        createdAt: nowIso,
      };

      // Deduct inventory stock
      for (const line of lineItems) {
        if (line.itemId) {
          const inv = store.items.find((x) => x.id === line.itemId);
          if (inv) {
            inv.stock = Math.round((inv.stock - line.quantity) * 1000) / 1000;
            inv.updatedAt = nowIso;
          }
        }
      }

      order.status = 'converted';
      order.convertedSaleId = saleId;
      order.updatedAt = nowIso;
      store.sales.unshift(newSale);

      await writeStore(store);
      res.status(201).json({
        sale: newSale,
        orders: store.orders,
        sales: store.sales,
        items: store.items,
      });
    } catch (err) {
      next(err);
    }
  });

  // Sales
  app.post('/api/admin/sales', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const dateStr = isValidDateStr(b.dateStr) ? b.dateStr : getTodayDateStr();
      const paymentType = b.paymentType === 'udhar' ? 'udhar' : 'cash';
      const selectedCustomerId =
        typeof b.customerId === 'string' ? b.customerId.trim() : '';
      const walkInName =
        typeof b.customerName === 'string' ? b.customerName.trim().slice(0, 100) : '';
      const walkInPhone =
        typeof b.customerPhone === 'string' ? b.customerPhone.trim().slice(0, 24) : '';
      const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 300) : '';

      const rawLines = Array.isArray(b.lineItems) ? b.lineItems : [];
      const lineItems: StoreSaleLineItem[] = rawLines
        .slice(0, 50)
        .map((l: unknown) => {
          const r = l && typeof l === 'object' ? (l as Record<string, unknown>) : {};
          const qty = Math.max(0.01, Number(r.quantity) || 0);
          const rate = Math.max(0, Number(r.rate) || 0);
          return {
            itemId: typeof r.itemId === 'string' ? r.itemId : '',
            name: typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '',
            unit: typeof r.unit === 'string' ? r.unit.trim().slice(0, 30) : 'عدد',
            quantity: qty,
            rate,
            total: Math.round(qty * rate * 100) / 100,
          };
        })
        .filter((l: StoreSaleLineItem) => l.name.length > 0 && l.quantity > 0);

      if (lineItems.length === 0) {
        res.status(400).json({ error: 'کم از کم ایک آئٹم درج کریں۔' });
        return;
      }

      const store = await readStore();
      const nowIso = new Date().toISOString();
      const saleId = createSafeId('sale');
      const billNumber = `BILL-${String(Date.now()).slice(-6)}`;
      const totalAmount =
        Math.round(lineItems.reduce((s, l) => s + l.total, 0) * 100) / 100;
      const paidAmount = paymentType === 'cash' ? totalAmount : 0;

      let finalCustomerId = selectedCustomerId;
      let finalCustomerName = walkInName || 'نقد کسٹمر';
      let finalCustomerPhone = walkInPhone;

      if (paymentType === 'udhar') {
        if (selectedCustomerId) {
          const cust = store.customers.find((c) => c.id === selectedCustomerId);
          if (cust) {
            finalCustomerName = cust.name;
            finalCustomerPhone = cust.phone;
            cust.totalUdhar = Math.round((cust.totalUdhar + totalAmount) * 100) / 100;
            cust.balance = Math.round((cust.balance + totalAmount) * 100) / 100;
            cust.updatedAt = nowIso;
          }
        } else {
          if (!walkInName) {
            res.status(400).json({ error: 'اُدھار بل کے لیے کسٹمر کا نام ضروری ہے۔' });
            return;
          }
          finalCustomerId = createSafeId('cust');
          store.customers.push({
            id: finalCustomerId,
            name: finalCustomerName,
            phone: finalCustomerPhone,
            address: '',
            totalUdhar: totalAmount,
            totalRecovery: 0,
            balance: totalAmount,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }

        if (totalAmount > 0) {
          store.udharEntries.unshift({
            id: createSafeId('udh'),
            customerId: finalCustomerId,
            customerName: finalCustomerName,
            type: 'udhar',
            amount: totalAmount,
            dateStr,
            saleId,
            note: `بل ${billNumber} (${lineItems.map((l) => l.name).join('، ')})`.slice(0, 300),
            createdAt: nowIso,
          });
        }
      }

      for (const l of lineItems) {
        if (l.itemId) {
          const inv = store.items.find((x) => x.id === l.itemId);
          if (inv) {
            inv.stock = Math.round((inv.stock - l.quantity) * 1000) / 1000;
            inv.updatedAt = nowIso;
          }
        }
      }

      const newSale = {
        id: saleId,
        billNumber,
        dateStr,
        customerId: finalCustomerId,
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        paymentType: paymentType as 'cash' | 'udhar',
        totalAmount,
        paidAmount,
        lineItems,
        sourceOrderId: '',
        notes,
        createdAt: nowIso,
      };
      store.sales.unshift(newSale);

      await writeStore(store);
      res.status(201).json({
        sale: newSale,
        sales: store.sales,
        items: store.items,
        customers: store.customers,
        udharEntries: store.udharEntries,
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/sales/:id', requireAdmin, async (req, res, next) => {
    try {
      const store = await readStore();
      store.sales = store.sales.filter((s) => s.id !== req.params.id);
      await writeStore(store);
      res.json({ sales: store.sales });
    } catch (err) {
      next(err);
    }
  });

  // Purchases
  app.post('/api/admin/purchases', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const dateStr = isValidDateStr(b.dateStr) ? b.dateStr : getTodayDateStr();
      const supplierName =
        typeof b.supplierName === 'string' && b.supplierName.trim()
          ? b.supplierName.trim().slice(0, 120)
          : 'ہول سیلر / سپلائر';
      const itemId = typeof b.itemId === 'string' ? b.itemId.trim() : '';
      const itemName = typeof b.itemName === 'string' ? b.itemName.trim().slice(0, 120) : '';
      const unit = typeof b.unit === 'string' ? b.unit.trim().slice(0, 30) : 'کلو';
      const quantity = Number(b.quantity) || 0;
      const purchaseRate = Math.max(0, Number(b.purchaseRate) || 0);
      const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 300) : '';

      if (!itemName || quantity <= 0) {
        res.status(400).json({ error: 'آئٹم کا نام اور درست مقدار درج کریں۔' });
        return;
      }

      const store = await readStore();
      const nowIso = new Date().toISOString();
      const totalAmount = Math.round(quantity * purchaseRate * 100) / 100;

      if (itemId) {
        const inv = store.items.find((i) => i.id === itemId);
        if (inv) {
          inv.stock = Math.round((inv.stock + quantity) * 1000) / 1000;
          inv.purchaseRate = purchaseRate;
          inv.updatedAt = nowIso;
        }
      }

      store.purchases.unshift({
        id: createSafeId('pur'),
        dateStr,
        supplierName,
        itemId,
        itemName,
        unit,
        quantity,
        purchaseRate,
        totalAmount,
        notes,
        createdAt: nowIso,
      });

      await writeStore(store);
      res.status(201).json({ purchases: store.purchases, items: store.items });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/purchases/:id', requireAdmin, async (req, res, next) => {
    try {
      const store = await readStore();
      store.purchases = store.purchases.filter((p) => p.id !== req.params.id);
      await writeStore(store);
      res.json({ purchases: store.purchases });
    } catch (err) {
      next(err);
    }
  });

  // Customers & Udhar
  app.post('/api/admin/customers', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const name = typeof b.name === 'string' ? b.name.trim().slice(0, 100) : '';
      const phone = typeof b.phone === 'string' ? b.phone.trim().slice(0, 24) : '';
      const address = typeof b.address === 'string' ? b.address.trim().slice(0, 300) : '';
      if (!name) {
        res.status(400).json({ error: 'کسٹمر کا نام لازمی ہے۔' });
        return;
      }

      const store = await readStore();
      const nowIso = new Date().toISOString();
      const cust = {
        id: createSafeId('cust'),
        name,
        phone,
        address,
        totalUdhar: 0,
        totalRecovery: 0,
        balance: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.customers.push(cust);
      store.customers.sort((a, b2) => a.name.localeCompare(b2.name));
      await writeStore(store);
      res.status(201).json({ customer: cust, customers: store.customers });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/customers/:id', requireAdmin, async (req, res, next) => {
    try {
      const store = await readStore();
      store.customers = store.customers.filter((c) => c.id !== req.params.id);
      await writeStore(store);
      res.json({ customers: store.customers });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/udhar', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const customerId = typeof b.customerId === 'string' ? b.customerId.trim() : '';
      const type = b.type === 'udhar' ? 'udhar' : 'recovery';
      const amount = Number(b.amount) || 0;
      const dateStr = isValidDateStr(b.dateStr) ? b.dateStr : getTodayDateStr();
      const note = typeof b.note === 'string' ? b.note.trim().slice(0, 300) : '';

      if (!customerId || amount <= 0) {
        res.status(400).json({ error: 'کسٹمر اور درست رقم درج کریں۔' });
        return;
      }

      const store = await readStore();
      const cust = store.customers.find((c) => c.id === customerId);
      if (!cust) {
        res.status(404).json({ error: 'کسٹمر نہیں ملا۔' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (type === 'udhar') {
        cust.totalUdhar = Math.round((cust.totalUdhar + amount) * 100) / 100;
        cust.balance = Math.round((cust.balance + amount) * 100) / 100;
      } else {
        cust.totalRecovery = Math.round((cust.totalRecovery + amount) * 100) / 100;
        cust.balance = Math.round((cust.balance - amount) * 100) / 100;
      }
      cust.updatedAt = nowIso;

      store.udharEntries.unshift({
        id: createSafeId('udh'),
        customerId: cust.id,
        customerName: cust.name,
        type,
        amount,
        dateStr,
        saleId: '',
        note,
        createdAt: nowIso,
      });

      await writeStore(store);
      res.status(201).json({ customers: store.customers, udharEntries: store.udharEntries });
    } catch (err) {
      next(err);
    }
  });

  // Expenses
  app.post('/api/admin/expenses', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const dateStr = isValidDateStr(b.dateStr) ? b.dateStr : getTodayDateStr();
      const category = typeof b.category === 'string' ? b.category.trim().slice(0, 60) : 'متفرق خرچ';
      const description =
        typeof b.description === 'string' ? b.description.trim().slice(0, 250) : '';
      const amount = Number(b.amount) || 0;

      if (amount <= 0) {
        res.status(400).json({ error: 'درست رقم درج کریں۔' });
        return;
      }

      const store = await readStore();
      store.expenses.unshift({
        id: createSafeId('exp'),
        dateStr,
        category,
        description,
        amount,
        createdAt: new Date().toISOString(),
      });
      await writeStore(store);
      res.status(201).json({ expenses: store.expenses });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/expenses/:id', requireAdmin, async (req, res, next) => {
    try {
      const store = await readStore();
      store.expenses = store.expenses.filter((e) => e.id !== req.params.id);
      await writeStore(store);
      res.json({ expenses: store.expenses });
    } catch (err) {
      next(err);
    }
  });

  // JSON Error Handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err);
    res.status(500).json({ error: 'سرور میں خرابی پیش آئی۔ براہِ کرم دوبارہ کوشش کریں۔' });
  });

  return app;
}
