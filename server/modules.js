import mongoose from 'mongoose';

export const INVENTORY_CATEGORIES = {
  seed: 'تقاوي', fertilizer: 'أسمدة', pesticide: 'مبيدات', feed: 'علف', part: 'قطع غيار', other: 'أخرى'
};
const ATT_STATUS = { present: 'حاضر', half: 'نصف يوم', absent: 'غائب' };
const ADJ_TYPES = { advance: 'سلفة', deduction: 'خصم', bonus: 'مكافأة' };

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
// Clamp money/quantity inputs to a sane non-negative range.
const bounded = (v, max = 1e9) => Math.min(Math.max(num(v), 0), max);
const toDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const clean = (v, max = 400) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);

export function monthKey(d = new Date()) {
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0');
}

export function monthRange(month) {
  const [y, m] = String(month || monthKey()).split('-').map(Number);
  const start = new Date(Date.UTC(y, (m || 1) - 1, 1));
  const end = new Date(Date.UTC(y, m || 1, 1));
  return { start, end };
}

export async function payrollFor(models, farmId, month) {
  const { Worker, Attendance, PayrollAdj } = models;
  const { start, end } = monthRange(month);
  const [workers, attendance, adjustments] = await Promise.all([
    Worker.find({ farm: farmId }).sort({ name: 1 }).lean(),
    Attendance.find({ farm: farmId, date: { $gte: start, $lt: end } }).lean(),
    PayrollAdj.find({ farm: farmId, month }).lean()
  ]);
  return workers.map((w) => {
    const att = attendance.filter((a) => String(a.worker) === String(w._id));
    const days = att.reduce((acc, a) => acc + (a.status === 'present' ? 1 : a.status === 'half' ? 0.5 : 0), 0);
    const adj = adjustments.filter((a) => String(a.worker) === String(w._id));
    const sum = (t) => adj.filter((a) => a.type === t).reduce((acc, a) => acc + num(a.amount), 0);
    const base = w.wageType === 'daily' ? days * num(w.wageAmount) : num(w.wageAmount);
    const advances = sum('advance');
    const deductions = sum('deduction');
    const bonus = sum('bonus');
    return {
      worker: { id: String(w._id), name: w.name, role: w.role, phone: w.phone, wageType: w.wageType, wageAmount: num(w.wageAmount), active: w.active !== false },
      days, base, advances, deductions, bonus,
      net: Math.round((base + bonus - advances - deductions) * 100) / 100,
      adjustments: adj.map((a) => ({ id: String(a._id), type: a.type, amount: num(a.amount), date: a.date, note: a.note }))
    };
  });
}

export async function farmModules(models, farmId, from, to) {
  const { InventoryItem, StockMovement, Purchase, Invoice, Photo } = models;
  const range = (field) => {
    const q = { farm: farmId };
    if (from || to) {
      q[field] = {};
      if (from) q[field].$gte = new Date(from);
      if (to) q[field].$lte = new Date(to);
    }
    return q;
  };
  const [inventory, movements, purchases, invoices, payroll, photos] = await Promise.all([
    InventoryItem.find({ farm: farmId }).sort({ name: 1 }).lean(),
    StockMovement.find(range('date')).sort({ date: -1 }).limit(300).populate('item', 'name unit').populate('engineer', 'name').lean(),
    Purchase.find(range('date')).sort({ date: -1 }).limit(100).lean(),
    Invoice.find(range('date')).sort({ date: -1 }).limit(200).lean(),
    payrollFor(models, farmId, monthKey()),
    Photo.find({ farm: farmId, ...range('date') }).select('-data').sort({ date: -1 }).limit(200).lean()
  ]);
  const inventoryValue = inventory.reduce((a, i) => a + num(i.quantity) * num(i.unitPrice), 0);
  const lowStock = inventory.filter((i) => num(i.quantity) <= num(i.minQuantity));
  const purchasesTotal = purchases.reduce((a, p) => a + num(p.total), 0);
  const paidTotal = invoices.filter((i) => i.status === 'paid').reduce((a, i) => a + num(i.total), 0);
  const unpaidTotal = invoices.filter((i) => i.status !== 'paid').reduce((a, i) => a + num(i.total), 0);
  const payrollDue = payroll.reduce((a, p) => a + p.net, 0);
  return {
    inventory, movements, purchases, invoices, payroll,
    photos: photos.map((p) => ({ id: String(p._id), title: p.title, description: p.description, date: p.date, kind: p.kind, refId: p.refId ? String(p.refId) : null, uploaderName: p.uploaderName, uploaderRole: p.uploaderRole, url: '/api/photos/' + String(p._id) + '/data' })),
    totals: {
      inventoryValue, inventoryCount: inventory.length, lowStockCount: lowStock.length,
      lowStock: lowStock.map((i) => ({ name: i.name, quantity: num(i.quantity), unit: i.unit, minQuantity: num(i.minQuantity) })),
      purchasesTotal, purchasesCount: purchases.length,
      invoicesCount: invoices.length, paidTotal, unpaidTotal, payrollDue, photosCount: photos.length
    }
  };
}

export function mountModules(app, ctx) {
  const { wrap, authRequired, farmAccess, ownerOnly, logActivity, audit, models } = ctx;
  const notify = ctx.notify || (async () => null);

  async function notifyOwner(req, label, detail, refId) {
    if (req.user.role !== 'engineer') return;
    await notify({
      userId: req.farm.owner,
      type: 'report',
      title: 'تقرير جديد من ' + req.user.name,
      body: label + ': ' + detail + ' — ' + req.farm.name,
      link: '/farms/' + String(req.farm._id),
      refId: refId ? String(refId) : '',
      farm: req.farm._id,
      actorName: req.user.name
    });
  }
  const { Farm, InventoryItem, StockMovement, Purchase, Worker, Attendance, PayrollAdj, Invoice } = models;

  async function guard(doc, user, res) {
    const farm = await Farm.findById(doc.farm);
    if (!farm) { res.status(404).json({ error: 'المزرعة غير موجودة' }); return null; }
    const isOwner = String(farm.owner) === String(user._id);
    const isEngineer = farm.engineers.some((e) => String(e) === String(user._id));
    if (!isOwner && !isEngineer) { res.status(403).json({ error: 'لا تملك صلاحية على هذه المزرعة' }); return null; }
    return { farm, isOwner };
  }

  app.get('/api/farms/:farmId/inventory', authRequired, farmAccess, wrap(async (req, res) => {
    const items = await InventoryItem.find({ farm: req.farm._id }).sort({ name: 1 }).lean();
    res.json({
      items: items.map((i) => ({ ...i, value: num(i.quantity) * num(i.unitPrice), low: num(i.quantity) <= num(i.minQuantity) })),
      categories: INVENTORY_CATEGORIES
    });
  }));

  app.post('/api/farms/:farmId/inventory', authRequired, farmAccess, wrap(async (req, res) => {
    const name = clean(req.body.name, 120);
    if (!name) return res.status(400).json({ error: 'اسم الصنف مطلوب' });
    const quantity = bounded(req.body.quantity);
    const item = await InventoryItem.create({
      farm: req.farm._id,
      name,
      category: INVENTORY_CATEGORIES[req.body.category] ? req.body.category : 'other',
      unit: clean(req.body.unit, 20) || 'كجم',
      quantity,
      minQuantity: bounded(req.body.minQuantity),
      unitPrice: bounded(req.body.unitPrice),
      supplier: clean(req.body.supplier, 120),
      notes: clean(req.body.notes, 500),
      updatedBy: req.user._id
    });
    if (quantity > 0) {
      await StockMovement.create({
        farm: req.farm._id, item: item._id, type: 'in', quantity, date: new Date(),
        reason: 'رصيد افتتاحي', engineer: req.user.role === 'engineer' ? req.user._id : undefined, createdBy: req.user._id
      });
    }
    await logActivity(req, req.farm._id, 'create', 'inventory', 'صنف مخزون: ' + item.name);
    await notifyOwner(req, 'صنف مخزون', item.name, item._id);
    res.status(201).json({ item });
  }));

  app.put('/api/inventory/:id', authRequired, wrap(async (req, res) => {
    const doc = await InventoryItem.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'الصنف غير موجود' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    for (const f of ['name', 'unit', 'supplier', 'notes']) if (req.body[f] !== undefined) doc[f] = clean(req.body[f], 200);
    for (const f of ['minQuantity', 'unitPrice']) if (req.body[f] !== undefined) doc[f] = bounded(req.body[f]);
    if (req.body.category && INVENTORY_CATEGORIES[req.body.category]) doc.category = req.body.category;
    doc.updatedBy = req.user._id;
    await doc.save();
    await logActivity(req, doc.farm, 'update', 'inventory', 'تعديل صنف: ' + doc.name);
    res.json({ item: doc });
  }));

  app.delete('/api/inventory/:id', authRequired, wrap(async (req, res) => {
    const doc = await InventoryItem.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'الصنف غير موجود' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    await StockMovement.deleteMany({ item: doc._id });
    await doc.deleteOne();
    await logActivity(req, g.farm._id, 'delete', 'inventory', 'حذف صنف: ' + doc.name);
    await audit(req, 'delete_inventory', doc.name, req.user);
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/movements', authRequired, farmAccess, wrap(async (req, res) => {
    const q = { farm: req.farm._id };
    if (req.query.from || req.query.to) {
      q.date = {};
      if (req.query.from) q.date.$gte = new Date(req.query.from);
      if (req.query.to) q.date.$lte = new Date(req.query.to);
    }
    const items = await StockMovement.find(q).sort({ date: -1 }).limit(400).populate('item', 'name unit').populate('engineer', 'name').lean();
    res.json({ items });
  }));

  app.post('/api/farms/:farmId/movements', authRequired, farmAccess, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.body.itemId)) return res.status(400).json({ error: 'اختر صنفاً من مخزن المزرعة' });
    const item = await InventoryItem.findOne({ _id: req.body.itemId, farm: req.farm._id });
    if (!item) return res.status(400).json({ error: 'اختر صنفاً من مخزن المزرعة' });
    const type = req.body.type === 'out' ? 'out' : 'in';
    const quantity = bounded(req.body.quantity);
    if (quantity <= 0) return res.status(400).json({ error: 'الكمية يجب أن تكون أكبر من صفر' });
    const d = toDate(req.body.date) || new Date();
    if (type === 'out' && quantity > num(item.quantity)) {
      return res.status(400).json({ error: 'الكمية المطلوبة أكبر من الرصيد المتاح (' + item.quantity + ' ' + item.unit + ')' });
    }
    const movement = await StockMovement.create({
      farm: req.farm._id, item: item._id, type, quantity, date: d,
      reason: clean(req.body.reason, 160), note: clean(req.body.note, 400),
      engineer: req.user._id, createdBy: req.user._id
    });
    item.quantity = type === 'in' ? num(item.quantity) + quantity : num(item.quantity) - quantity;
    item.updatedBy = req.user._id;
    await item.save();
    await logActivity(req, req.farm._id, 'create', 'movement', (type === 'in' ? 'إضافة للمخزن: ' : 'صرف من المخزن: ') + item.name + ' ' + quantity + ' ' + item.unit);
    await notifyOwner(req, type === 'in' ? 'إضافة للمخزن' : 'صرف من المخزن', item.name + ' ' + quantity + ' ' + item.unit, movement._id);
    res.status(201).json({ movement, item });
  }));

  app.delete('/api/movements/:id', authRequired, wrap(async (req, res) => {
    const doc = await StockMovement.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'الحركة غير موجودة' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    const item = await InventoryItem.findById(doc.item);
    if (item) {
      item.quantity = doc.type === 'in' ? Math.max(0, num(item.quantity) - num(doc.quantity)) : num(item.quantity) + num(doc.quantity);
      await item.save();
    }
    await doc.deleteOne();
    await logActivity(req, g.farm._id, 'delete', 'movement', 'حذف حركة مخزن');
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/purchases', authRequired, farmAccess, wrap(async (req, res) => {
    const items = await Purchase.find({ farm: req.farm._id }).sort({ date: -1 }).limit(200).lean();
    res.json({ items });
  }));

  app.post('/api/farms/:farmId/purchases', authRequired, farmAccess, wrap(async (req, res) => {
    const supplierName = clean(req.body.supplierName, 140);
    if (!supplierName) return res.status(400).json({ error: 'اسم المورد مطلوب' });
    const d = toDate(req.body.date);
    if (!d) return res.status(400).json({ error: 'تاريخ الفاتورة غير صحيح' });
    const rawItems = Array.isArray(req.body.items) ? req.body.items.slice(0, 40) : [];
    const lines = rawItems.map((l) => ({
      itemId: mongoose.isValidObjectId(l.itemId) ? l.itemId : undefined,
      name: clean(l.name, 140),
      unit: clean(l.unit, 20) || 'كجم',
      quantity: bounded(l.quantity),
      unitPrice: bounded(l.unitPrice)
    })).filter((l) => l.name && l.quantity > 0);
    if (lines.length === 0) return res.status(400).json({ error: 'أضف بنداً واحداً على الأقل بكمية أكبر من صفر' });
    const total = lines.reduce((a, l) => a + l.quantity * l.unitPrice, 0);
    const purchase = await Purchase.create({
      farm: req.farm._id, supplierName, invoiceNo: clean(req.body.invoiceNo, 60), date: d,
      items: lines, total, paid: !!req.body.paid, notes: clean(req.body.notes, 500), createdBy: req.user._id
    });
    for (const l of lines) {
      let item = l.itemId ? await InventoryItem.findOne({ _id: l.itemId, farm: req.farm._id }) : null;
      if (!item) {
        item = await InventoryItem.findOne({ farm: req.farm._id, name: l.name });
        if (!item) {
          item = await InventoryItem.create({
            farm: req.farm._id, name: l.name, unit: l.unit, quantity: 0, minQuantity: 0,
            unitPrice: l.unitPrice, supplier: supplierName, updatedBy: req.user._id
          });
        }
      }
      item.quantity = num(item.quantity) + l.quantity;
      if (l.unitPrice > 0) item.unitPrice = l.unitPrice;
      item.updatedBy = req.user._id;
      await item.save();
      await StockMovement.create({
        farm: req.farm._id, item: item._id, type: 'in', quantity: l.quantity, date: d,
        reason: 'فاتورة شراء — ' + supplierName, engineer: req.user._id, createdBy: req.user._id, purchase: purchase._id
      });
    }
    await logActivity(req, req.farm._id, 'create', 'purchase', 'فاتورة شراء من ' + supplierName + ' بمبلغ ' + total);
    await notifyOwner(req, 'فاتورة شراء', supplierName + ' بمبلغ ' + total, null);
    res.status(201).json({ purchase });
  }));

  app.delete('/api/purchases/:id', authRequired, wrap(async (req, res) => {
    const doc = await Purchase.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'الفاتورة غير موجودة' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    const movements = await StockMovement.find({ purchase: doc._id });
    for (const m of movements) {
      const item = await InventoryItem.findById(m.item);
      if (item) {
        item.quantity = Math.max(0, num(item.quantity) - num(m.quantity));
        await item.save();
      }
      await m.deleteOne();
      // لو الصنف اتعمل أوتوماتيك من الفاتورة دي ومالوش أي حركة تانية ورصيده صفر، نشيله
      if (item) {
        const stillUsed = await StockMovement.countDocuments({ item: item._id });
        if (stillUsed === 0 && num(item.quantity) === 0) await item.deleteOne();
      }
    }
    await doc.deleteOne();
    await logActivity(req, g.farm._id, 'delete', 'purchase', 'حذف فاتورة شراء من ' + doc.supplierName);
    await audit(req, 'delete_purchase', doc.supplierName, req.user);
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/workers', authRequired, farmAccess, wrap(async (req, res) => {
    const items = await Worker.find({ farm: req.farm._id }).sort({ name: 1 }).lean();
    res.json({ items });
  }));

  app.post('/api/farms/:farmId/workers', authRequired, farmAccess, wrap(async (req, res) => {
    const name = clean(req.body.name, 120);
    if (!name) return res.status(400).json({ error: 'اسم العامل مطلوب' });
    const wageAmount = bounded(req.body.wageAmount);
    const worker = await Worker.create({
      farm: req.farm._id, name, phone: clean(req.body.phone, 30), role: clean(req.body.role, 60) || 'عامل',
      wageType: req.body.wageType === 'monthly' ? 'monthly' : 'daily', wageAmount
    });
    await logActivity(req, req.farm._id, 'create', 'worker', 'إضافة عامل: ' + worker.name);
    res.status(201).json({ worker });
  }));

  app.put('/api/workers/:id', authRequired, wrap(async (req, res) => {
    const doc = await Worker.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'العامل غير موجود' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    for (const f of ['name', 'phone', 'role']) if (req.body[f] !== undefined) doc[f] = clean(req.body[f], 120);
    if (req.body.wageType) doc.wageType = req.body.wageType === 'monthly' ? 'monthly' : 'daily';
    if (req.body.wageAmount !== undefined) doc.wageAmount = bounded(req.body.wageAmount);
    if (req.body.active !== undefined) doc.active = !!req.body.active;
    await doc.save();
    await logActivity(req, doc.farm, 'update', 'worker', 'تعديل عامل: ' + doc.name);
    res.json({ worker: doc });
  }));

  app.delete('/api/workers/:id', authRequired, wrap(async (req, res) => {
    const doc = await Worker.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'العامل غير موجود' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    await Attendance.deleteMany({ worker: doc._id });
    await PayrollAdj.deleteMany({ worker: doc._id });
    await doc.deleteOne();
    await logActivity(req, g.farm._id, 'delete', 'worker', 'حذف عامل: ' + doc.name);
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/attendance', authRequired, farmAccess, wrap(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : monthKey();
    const { start, end } = monthRange(month);
    const items = await Attendance.find({ farm: req.farm._id, date: { $gte: start, $lt: end } }).sort({ date: 1 }).lean();
    res.json({ items, month, statuses: ATT_STATUS });
  }));

  app.post('/api/farms/:farmId/attendance', authRequired, farmAccess, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.body.workerId)) return res.status(400).json({ error: 'اختر عاملاً من عمال المزرعة' });
    const worker = await Worker.findOne({ _id: req.body.workerId, farm: req.farm._id });
    if (!worker) return res.status(400).json({ error: 'اختر عاملاً من عمال المزرعة' });
    const d = toDate(req.body.date);
    if (!d) return res.status(400).json({ error: 'تاريخ الحضور غير صحيح' });
    d.setUTCHours(0, 0, 0, 0);
    const status = ['present', 'half', 'absent'].includes(req.body.status) ? req.body.status : 'present';
    const doc = await Attendance.findOneAndUpdate(
      { farm: req.farm._id, worker: worker._id, date: d },
      { $set: { status, note: clean(req.body.note, 200), createdBy: req.user._id } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    await logActivity(req, req.farm._id, 'create', 'attendance', 'حضور ' + worker.name + ': ' + ATT_STATUS[status]);
    res.status(201).json({ attendance: doc });
  }));

  app.delete('/api/attendance/:id', authRequired, wrap(async (req, res) => {
    const doc = await Attendance.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'السجل غير موجود' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner && String(doc.createdBy || '') !== String(req.user._id)) {
      return res.status(403).json({ error: 'حذف الحضور لصاحب المزرعة أو من سجّله فقط' });
    }
    await doc.deleteOne();
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/adjustments', authRequired, farmAccess, wrap(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : monthKey();
    const items = await PayrollAdj.find({ farm: req.farm._id, month }).sort({ date: -1 }).lean();
    res.json({ items, month, types: ADJ_TYPES });
  }));

  app.post('/api/farms/:farmId/adjustments', authRequired, farmAccess, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.body.workerId)) return res.status(400).json({ error: 'اختر عاملاً من عمال المزرعة' });
    const worker = await Worker.findOne({ _id: req.body.workerId, farm: req.farm._id });
    if (!worker) return res.status(400).json({ error: 'اختر عاملاً من عمال المزرعة' });
    const amount = bounded(req.body.amount);
    if (amount <= 0) return res.status(400).json({ error: 'المبلغ يجب أن يكون أكبر من صفر' });
    const month = /^\d{4}-\d{2}$/.test(req.body.month || '') ? req.body.month : monthKey();
    const type = ['advance', 'deduction', 'bonus'].includes(req.body.type) ? req.body.type : 'advance';
    const doc = await PayrollAdj.create({
      farm: req.farm._id, worker: worker._id, month, type, amount,
      date: toDate(req.body.date) || new Date(), note: clean(req.body.note, 300), createdBy: req.user._id
    });
    await logActivity(req, req.farm._id, 'create', 'payroll', ADJ_TYPES[type] + ' لـ ' + worker.name + ' بمبلغ ' + amount);
    res.status(201).json({ adjustment: doc });
  }));

  app.delete('/api/adjustments/:id', authRequired, wrap(async (req, res) => {
    const doc = await PayrollAdj.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'السجل غير موجود' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    await doc.deleteOne();
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/payroll', authRequired, farmAccess, wrap(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : monthKey();
    const rows = await payrollFor(models, req.farm._id, month);
    res.json({ month, rows, total: rows.reduce((a, r) => a + r.net, 0), types: ADJ_TYPES, statuses: ATT_STATUS });
  }));

  app.get('/api/farms/:farmId/invoices', authRequired, farmAccess, wrap(async (req, res) => {
    const items = await Invoice.find({ farm: req.farm._id }).sort({ date: -1 }).limit(200).lean();
    const paid = items.filter((i) => i.status === 'paid').reduce((a, i) => a + num(i.total), 0);
    const unpaid = items.filter((i) => i.status !== 'paid').reduce((a, i) => a + num(i.total), 0);
    res.json({ items, totals: { paid, unpaid } });
  }));

  app.post('/api/farms/:farmId/invoices', authRequired, farmAccess, wrap(async (req, res) => {
    const customerName = clean(req.body.customerName, 140);
    if (!customerName) return res.status(400).json({ error: 'اسم العميل مطلوب' });
    const d = toDate(req.body.date);
    if (!d) return res.status(400).json({ error: 'تاريخ الفاتورة غير صحيح' });
    const lines = (Array.isArray(req.body.items) ? req.body.items.slice(0, 40) : [])
      .map((l) => ({ crop: clean(l.crop, 120), quantity: bounded(l.quantity), unit: clean(l.unit, 20) || 'طن', unitPrice: bounded(l.unitPrice) }))
      .filter((l) => l.crop && l.quantity > 0);
    if (lines.length === 0) return res.status(400).json({ error: 'أضف بنداً واحداً على الأقل' });
    const total = lines.reduce((a, l) => a + l.quantity * l.unitPrice, 0);
    const status = req.body.status === 'paid' ? 'paid' : 'unpaid';
    const invoice = await Invoice.create({
      farm: req.farm._id, customerName, customerPhone: clean(req.body.customerPhone, 30),
      invoiceNo: clean(req.body.invoiceNo, 60) || 'INV-' + Date.now().toString().slice(-6),
      date: d, items: lines, total, status, paidAt: status === 'paid' ? d : undefined,
      notes: clean(req.body.notes, 400), createdBy: req.user._id
    });
    await logActivity(req, req.farm._id, 'create', 'invoice', 'فاتورة بيع لـ ' + customerName + ' بمبلغ ' + total);
    await notifyOwner(req, 'فاتورة بيع', customerName + ' بمبلغ ' + total, null);
    res.status(201).json({ invoice });
  }));

  app.put('/api/invoices/:id', authRequired, wrap(async (req, res) => {
    const doc = await Invoice.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'الفاتورة غير موجودة' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (req.body.status) {
      doc.status = req.body.status === 'paid' ? 'paid' : 'unpaid';
      doc.paidAt = doc.status === 'paid' ? new Date() : undefined;
      await logActivity(req, doc.farm, 'update', 'invoice', 'تغيير حالة فاتورة ' + doc.customerName + ' إلى ' + (doc.status === 'paid' ? 'مدفوعة' : 'غير مدفوعة'));
    }
    if (req.body.notes !== undefined) doc.notes = clean(req.body.notes, 400);
    await doc.save();
    res.json({ invoice: doc });
  }));

  app.delete('/api/invoices/:id', authRequired, wrap(async (req, res) => {
    const doc = await Invoice.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'الفاتورة غير موجودة' });
    const g = await guard(doc, req.user, res);
    if (!g) return;
    if (!g.isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    await doc.deleteOne();
    await logActivity(req, g.farm._id, 'delete', 'invoice', 'حذف فاتورة ' + doc.customerName);
    await audit(req, 'delete_invoice', doc.customerName, req.user);
    res.json({ ok: true });
  }));

  app.get('/api/farms/:farmId/modules', authRequired, farmAccess, wrap(async (req, res) => {
    const data = await farmModules(models, req.farm._id, req.query.from, req.query.to);
    res.json(data);
  }));
}
