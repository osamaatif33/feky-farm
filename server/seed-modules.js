import { InventoryItem, StockMovement, Purchase, Worker, Attendance, PayrollAdj, Invoice } from './models.js';

export function currentMonth() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export async function seedModules({ farm1, farm2, mahmoud, sara }) {
  const m = currentMonth();
  const [y, mo] = m.split('-').map(Number);
  const day = (n) => new Date(Date.UTC(y, mo - 1, n, 9));

  // ---------- المخزون ----------
  const inv1 = await InventoryItem.insertMany([
    { farm: farm1._id, name: 'تقاوي قمح جيزة 171', category: 'seed', unit: 'شيكارة', quantity: 14, minQuantity: 6, unitPrice: 950, supplier: 'إدارة الإرشاد', updatedBy: mahmoud._id },
    { farm: farm1._id, name: 'يوريا 46%', category: 'fertilizer', unit: 'شيكارة', quantity: 22, minQuantity: 10, unitPrice: 720, supplier: 'الجمعية الزراعية', updatedBy: mahmoud._id },
    { farm: farm1._id, name: 'مانكوزيب 80%', category: 'pesticide', unit: 'كجم', quantity: 4, minQuantity: 6, unitPrice: 240, updatedBy: mahmoud._id },
    { farm: farm1._id, name: 'علف مركز', category: 'feed', unit: 'شيكارة', quantity: 8, minQuantity: 5, unitPrice: 610, updatedBy: mahmoud._id },
    { farm: farm1._id, name: 'فلتر شبكة ري', category: 'part', unit: 'قطعة', quantity: 2, minQuantity: 3, unitPrice: 850, updatedBy: mahmoud._id },
    { farm: farm1._id, name: 'سولار', category: 'other', unit: 'لتر', quantity: 120, minQuantity: 50, unitPrice: 15.5, updatedBy: mahmoud._id }
  ]);
  const inv2 = await InventoryItem.insertMany([
    { farm: farm2._id, name: 'تقاوي طماطم هجين', category: 'seed', unit: 'علبة', quantity: 32, minQuantity: 10, unitPrice: 480, updatedBy: sara._id },
    { farm: farm2._id, name: 'سماد NPK 19-19-19', category: 'fertilizer', unit: 'شيكارة', quantity: 11, minQuantity: 6, unitPrice: 1150, updatedBy: sara._id },
    { farm: farm2._id, name: 'أمستار توب', category: 'pesticide', unit: 'لتر', quantity: 3, minQuantity: 4, unitPrice: 620, updatedBy: sara._id },
    { farm: farm2._id, name: 'نقاطات 4 لتر/ساعة', category: 'part', unit: 'متر', quantity: 2200, minQuantity: 500, unitPrice: 3, updatedBy: sara._id },
    { farm: farm2._id, name: 'شبكة تظليل 60%', category: 'other', unit: 'متر', quantity: 40, minQuantity: 50, unitPrice: 35, updatedBy: sara._id }
  ]);

  // ---------- حركات المخزن ----------
  const moves1 = [
    [inv1[1], 'out', 4, day(3), 'تسميد القمح', mahmoud],
    [inv1[0], 'out', 2, day(5), 'إعادة زراعة القطاع الجنوبي', mahmoud],
    [inv1[2], 'out', 2, day(6), 'رش اللفحة', mahmoud],
    [inv1[5], 'out', 30, day(7), 'تشغيل المولد', mahmoud],
    [inv1[3], 'in', 5, day(9), 'مرتجع من المخزن الفرعي', mahmoud]
  ];
  const moves2 = [
    [inv2[1], 'out', 4, day(4), 'تسميد الطماطم', sara],
    [inv2[2], 'out', 1, day(8), 'رش البياض الدقيقي', sara],
    [inv2[3], 'out', 300, day(10), 'تغيير نقاطات', sara],
    [inv2[0], 'in', 8, day(2), 'توريد تقاوي جديدة', sara]
  ];
  for (const [item, type, qty, date, reason, eng] of [...moves1, ...moves2]) {
    await StockMovement.create({
      farm: item.farm, item: item._id, type, quantity: qty, date, reason,
      engineer: eng._id, createdBy: eng._id
    });
  }

  // ---------- المشتريات ----------
  await Purchase.create({
    farm: farm1._id, supplierName: 'شركة الدلتا للأسمدة', invoiceNo: 'P-1042', date: day(2),
    items: [
      { itemId: inv1[1]._id, name: 'يوريا 46%', unit: 'شيكارة', quantity: 10, unitPrice: 720 },
      { itemId: inv1[3]._id, name: 'علف مركز', unit: 'شيكارة', quantity: 5, unitPrice: 610 }
    ],
    total: 10250, paid: true, createdBy: mahmoud._id
  });
  await Purchase.create({
    farm: farm1._id, supplierName: 'محل الزقازيق للمبيدات', invoiceNo: 'P-1051', date: day(6),
    items: [{ itemId: inv1[2]._id, name: 'مانكوزيب 80%', unit: 'كجم', quantity: 6, unitPrice: 240 }],
    total: 1440, paid: false, createdBy: mahmoud._id
  });
  await Purchase.create({
    farm: farm2._id, supplierName: 'شركة الوادي للتقاوي', invoiceNo: 'P-2207', date: day(2),
    items: [{ itemId: inv2[0]._id, name: 'تقاوي طماطم هجين', unit: 'علبة', quantity: 8, unitPrice: 480 }],
    total: 3840, paid: true, createdBy: sara._id
  });
  // الفاتورة الثانية زوّدت أرصدة المخزن فعلياً
  for (const [item, qty] of [[inv1[1], 10], [inv1[3], 5], [inv1[2], 6], [inv2[0], 8]]) {
    item.quantity = Number(item.quantity) + qty;
    await item.save();
  }

  // ---------- العمال والحضور ----------
  const w1 = await Worker.insertMany([
    { farm: farm1._id, name: 'عبده سالم', role: 'عامل ري', wageType: 'daily', wageAmount: 250, phone: '+201111000111' },
    { farm: farm1._id, name: 'حسن مبروك', role: 'عامل حقل', wageType: 'daily', wageAmount: 230 },
    { farm: farm1._id, name: 'سيد الشحات', role: 'مشرف مخزن', wageType: 'monthly', wageAmount: 6000 }
  ]);
  const w2 = await Worker.insertMany([
    { farm: farm2._id, name: 'فتحي عبد الله', role: 'عامل صوب', wageType: 'daily', wageAmount: 260 },
    { farm: farm2._id, name: 'رمضان عيد', role: 'عامل ري', wageType: 'daily', wageAmount: 240 },
    { farm: farm2._id, name: 'منى صابر', role: 'عاملة تعبئة', wageType: 'monthly', wageAmount: 5200 }
  ]);

  const days = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13];
  for (const w of w1) {
    for (const d of days) {
      const status = d === 4 && w.name === 'حسن مبروك' ? 'half' : d === 8 && w.name === 'عبده سالم' ? 'absent' : 'present';
      await Attendance.create({ farm: farm1._id, worker: w._id, date: day(d), status, createdBy: mahmoud._id });
    }
  }
  for (const w of w2) {
    for (const d of days) {
      const status = d === 3 && w.name === 'رمضان عيد' ? 'absent' : 'present';
      await Attendance.create({ farm: farm2._id, worker: w._id, date: day(d), status, createdBy: sara._id });
    }
  }

  await PayrollAdj.insertMany([
    { farm: farm1._id, worker: w1[0]._id, month: m, type: 'advance', amount: 500, date: day(5), note: 'سلفة نص الشهر', createdBy: mahmoud._id },
    { farm: farm1._id, worker: w1[1]._id, month: m, type: 'deduction', amount: 120, date: day(6), note: 'تأخير', createdBy: mahmoud._id },
    { farm: farm1._id, worker: w1[2]._id, month: m, type: 'bonus', amount: 300, date: day(9), note: 'جرد المخزن', createdBy: mahmoud._id },
    { farm: farm2._id, worker: w2[0]._id, month: m, type: 'advance', amount: 400, date: day(4), note: 'سلفة', createdBy: sara._id },
    { farm: farm2._id, worker: w2[2]._id, month: m, type: 'deduction', amount: 200, date: day(7), note: 'غياب بدون إذن', createdBy: sara._id }
  ]);

  // ---------- الفواتير ----------
  await Invoice.insertMany([
    {
      farm: farm1._id, customerName: 'مطحن الزقازيق', customerPhone: '+201222333444', invoiceNo: 'INV-1001', date: day(3),
      items: [{ crop: 'قمح', quantity: 18, unit: 'طن', unitPrice: 11000 }], total: 198000, status: 'paid', paidAt: day(3), createdBy: mahmoud._id
    },
    {
      farm: farm1._id, customerName: 'مزرعة ألبان الشرقية', customerPhone: '+201000555666', invoiceNo: 'INV-1002', date: day(7),
      items: [{ crop: 'برسيم', quantity: 25, unit: 'طن', unitPrice: 1500 }], total: 37500, status: 'unpaid', createdBy: mahmoud._id
    },
    {
      farm: farm2._id, customerName: 'سوق الجملة — البحيرة', customerPhone: '+201333444555', invoiceNo: 'INV-2001', date: day(5),
      items: [
        { crop: 'طماطم', quantity: 12, unit: 'طن', unitPrice: 6500 },
        { crop: 'خيار', quantity: 6, unit: 'طن', unitPrice: 8000 }
      ],
      total: 126000, status: 'paid', paidAt: day(5), createdBy: sara._id
    },
    {
      farm: farm2._id, customerName: 'تاجر تصدير — الإسكندرية', customerPhone: '+201555666777', invoiceNo: 'INV-2002', date: day(9),
      items: [{ crop: 'طماطم', quantity: 18, unit: 'طن', unitPrice: 6800 }], total: 122400, status: 'unpaid', createdBy: sara._id
    }
  ]);

  console.log('[seed] modules: inventory, movements, purchases, workers, attendance, payroll, invoices');
}
