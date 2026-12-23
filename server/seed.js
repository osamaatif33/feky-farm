import bcrypt from 'bcryptjs';
import { User, Farm, Pesticide, WarehouseItem, Expense, Revenue, Visit, Activity } from './models.js';
import { seedModules } from './seed-modules.js';

const D = (s) => new Date(s + 'T09:00:00.000Z');

export async function seed() {
  const pass = await bcrypt.hash('demo1234', 10);

  const owner = await User.create({
    name: 'أحمد فتحي', email: 'owner@agricore.app', passwordHash: pass, role: 'owner',
    phone: '+201280146600', title: 'صاحب المزرعة', bio: 'يدير مزرعتين في الشرقية والبحيرة.'
  });
  const mahmoud = await User.create({
    name: 'محمود عبد الرحمن', email: 'mahmoud@agricore.app', passwordHash: pass, role: 'engineer', createdBy: owner._id,
    phone: '+201000112233', title: 'مهندس زراعي', specialty: 'وقاية النبات',
    bio: 'مهندس وقاية نبات، متابعة الرش وبرامج المكافحة.'
  });
  const sara = await User.create({
    name: 'سارة فؤاد', email: 'sara@agricore.app', passwordHash: pass, role: 'engineer', createdBy: owner._id,
    phone: '+201000445566', title: 'مهندسة زراعية', specialty: 'الإنتاج النباتي',
    bio: 'مهندسة إنتاج نباتي، متابعة الصوب والمحاصيل الصيفية.'
  });

  const farm1 = await Farm.create({
    name: 'مزرعة النيل', owner: owner._id, engineers: [mahmoud._id],
    governorate: 'الشرقية', areaFeddan: 12, soilType: 'طينية', waterSource: 'ري بالغمر من الترعة',
    establishedYear: 2018, produce: 'قمح وبرسيم وذرة',
    description: 'مزرعة حقلية على مساحة 12 فداناً، تعتمد على دورة قمح وبرسيم وذرة، وفيها مخزن ومحطة ري تحتاج صيانة دورية.',
    crops: [
      { name: 'قمح', areaFeddan: 6, plantingDate: D('2026-11-12'), expectedHarvestDate: D('2027-04-25'), status: 'growing' },
      { name: 'برسيم', areaFeddan: 3, plantingDate: D('2026-10-05'), expectedHarvestDate: D('2027-03-10'), status: 'growing' },
      { name: 'ذرة', areaFeddan: 3, plantingDate: D('2026-05-20'), expectedHarvestDate: D('2026-09-28'), status: 'done' }
    ],
    notes: 'الترعة تصل إلى المزرعة يومي السبت والثلاثاء.'
  });

  const farm2 = await Farm.create({
    name: 'مزرعة الوادي', owner: owner._id, engineers: [sara._id],
    governorate: 'البحيرة', areaFeddan: 8, soilType: 'رملية', waterSource: 'ري بالتنقيط من بئر',
    establishedYear: 2021, produce: 'طماطم وخيار وفلفل',
    description: 'مزرعة خضروات على 8 أفدنة بنظام تنقيط وبئر ارتوازي، محاصيل شتوية للتصدير والسوق المحلي.',
    crops: [
      { name: 'طماطم', areaFeddan: 4, plantingDate: D('2026-09-25'), expectedHarvestDate: D('2027-01-20'), status: 'flowering' },
      { name: 'خيار', areaFeddan: 2, plantingDate: D('2026-10-10'), expectedHarvestDate: D('2026-12-30'), status: 'harvest' },
      { name: 'فلفل', areaFeddan: 2, plantingDate: D('2026-10-15'), expectedHarvestDate: D('2027-02-10'), status: 'growing' }
    ],
    notes: 'البئر يعمل بمولد احتياطي عند انقطاع الكهرباء.'
  });

  const activity = [];
  const log = (farm, actor, action, entity, summary, at) => activity.push({
    farm: farm ? farm._id : null, actor: actor._id, actorName: actor.name, actorRole: actor.role, action, entity, summary, at
  });

  const pesticides = [
    [farm1, mahmoud, { productName: 'تلت 25% EC', activeIngredient: 'Tebuconazole', targetPest: 'الصدأ الأصفر', doseAmount: 0.5, doseUnit: 'لتر/فدان', areaFeddan: 6, safetyPeriodDays: 21, applicationDate: D('2026-12-03'), harvestDate: D('2027-04-25'), cost: 1450, notes: 'رشة وقائية بعد ظهور أول إصابة خفيفة.' }],
    [farm1, mahmoud, { productName: 'مانكوزيب 80% WP', activeIngredient: 'Mancozeb', targetPest: 'اللفحة المتأخرة', doseAmount: 1.5, doseUnit: 'كجم/فدان', areaFeddan: 6, safetyPeriodDays: 5, applicationDate: D('2026-11-24'), harvestDate: D('2027-04-25'), cost: 900 }],
    [farm1, mahmoud, { productName: 'أكتارا 25% WG', activeIngredient: 'Thiamethoxam', targetPest: 'المن', doseAmount: 0.1, doseUnit: 'كجم/فدان', areaFeddan: 3, safetyPeriodDays: 14, applicationDate: D('2026-11-10'), harvestDate: D('2026-12-20'), cost: 620, notes: 'على البرسيم فقط.' }],
    [farm1, mahmoud, { productName: 'راوند أب', activeIngredient: 'Glyphosate', targetPest: 'الحشائش الحولية', doseAmount: 3, doseUnit: 'لتر/فدان', areaFeddan: 3, safetyPeriodDays: 7, applicationDate: D('2026-10-18'), cost: 780 }],
    [farm2, sara, { productName: 'أمستار توب 50% SC', activeIngredient: 'Azoxystrobin', targetPest: 'البياض الدقيقي', doseAmount: 0.25, doseUnit: 'لتر/فدان', areaFeddan: 4, safetyPeriodDays: 3, applicationDate: D('2026-12-08'), harvestDate: D('2027-01-20'), cost: 1650, notes: 'مع إضافة مادة ناشرة.' }],
    [farm2, sara, { productName: 'أباميكتين 1.8% EC', activeIngredient: 'Abamectin', targetPest: 'العنكبوت الأحمر', doseAmount: 0.4, doseUnit: 'لتر/فدان', areaFeddan: 2, safetyPeriodDays: 7, applicationDate: D('2026-11-28'), harvestDate: D('2026-12-30'), cost: 1250 }],
    [farm2, sara, { productName: 'كوبرافيت 50% WP', activeIngredient: 'Copper oxychloride', targetPest: 'الندوة المبكرة', doseAmount: 1.5, doseUnit: 'كجم/فدان', areaFeddan: 4, safetyPeriodDays: 10, applicationDate: D('2026-11-15'), harvestDate: D('2027-01-20'), cost: 980 }]
  ];
  for (const [farm, eng, data] of pesticides) {
    await Pesticide.create({ farm: farm._id, engineer: eng._id, createdBy: eng._id, ...data });
    log(farm, eng, 'create', 'pesticide', 'مبيد: ' + data.productName, data.applicationDate);
  }

  const stock = [
    [farm1, mahmoud, { name: 'موتور ري 5 حصان', category: 'tool', quantity: 2, unit: 'قطعة', minQuantity: 1, unitPrice: 8500, supplier: 'ورشة الزقازيق' }],
    [farm1, mahmoud, { name: 'خرطوم ري 16 مم', category: 'material', quantity: 400, unit: 'متر', minQuantity: 100, unitPrice: 12, supplier: 'مؤسسة الري الحديث' }],
    [farm1, mahmoud, { name: 'سماد يوريا 46%', category: 'fertilizer', quantity: 25, unit: 'شيكارة', minQuantity: 10, unitPrice: 720, supplier: 'الجمعية الزراعية' }],
    [farm1, mahmoud, { name: 'تقاوي قمح جيزة 171', category: 'seed', quantity: 8, unit: 'شيكارة', minQuantity: 4, unitPrice: 950, supplier: 'إدارة الإرشاد' }],
    [farm1, mahmoud, { name: 'مبيد مانكوزيب', category: 'pesticide', quantity: 6, unit: 'كجم', minQuantity: 3, unitPrice: 240 }],
    [farm1, mahmoud, { name: 'مولد كهرباء 10 ك.ف.أ', category: 'tool', quantity: 1, unit: 'قطعة', minQuantity: 1, unitPrice: 22000 }],
    [farm2, sara, { name: 'شبكة تظليل 60%', category: 'material', quantity: 200, unit: 'متر', minQuantity: 50, unitPrice: 35 }],
    [farm2, sara, { name: 'سماد NPK 19-19-19', category: 'fertilizer', quantity: 15, unit: 'شيكارة', minQuantity: 6, unitPrice: 1150 }],
    [farm2, sara, { name: 'نقاطات 4 لتر/ساعة', category: 'material', quantity: 3000, unit: 'متر', minQuantity: 500, unitPrice: 3 }],
    [farm2, sara, { name: 'ماكينة رش ظهرية', category: 'tool', quantity: 3, unit: 'قطعة', minQuantity: 1, unitPrice: 3400 }],
    [farm2, sara, { name: 'تقاوي طماطم هجين', category: 'seed', quantity: 40, unit: 'علبة', minQuantity: 10, unitPrice: 480 }]
  ];
  for (const [farm, eng, data] of stock) {
    await WarehouseItem.create({ farm: farm._id, updatedBy: eng._id, ...data });
    log(farm, eng, 'create', 'warehouse', 'صنف مخزن: ' + data.name, D('2026-11-01'));
  }

  const expenses = [
    [farm1, mahmoud, { date: D('2026-12-05'), category: 'labor', description: 'عمال رش القمح (٤ عمال)', amount: 3500, paidTo: 'مقاول عمالة' }],
    [farm1, mahmoud, { date: D('2026-11-14'), category: 'seeds', description: 'تقاوي قمح جيزة 171', amount: 7600, paidTo: 'إدارة الإرشاد' }],
    [farm1, mahmoud, { date: D('2026-11-20'), category: 'fertilizer', description: 'يوريا 46% (20 شيكارة)', amount: 14400, paidTo: 'الجمعية الزراعية' }],
    [farm1, mahmoud, { date: D('2026-12-03'), category: 'pesticide', description: 'مبيد تلت 25% EC', amount: 1450, paidTo: 'محل المبيدات' }],
    [farm1, mahmoud, { date: D('2026-10-22'), category: 'irrigation', description: 'صيانة محطة الري وتغيير طلمبة', amount: 2200, paidTo: 'ورشة الزقازيق' }],
    [farm1, mahmoud, { date: D('2026-11-30'), category: 'transport', description: 'نقل التقاوي والأسمدة', amount: 1800, paidTo: 'سائق' }],
    [farm1, mahmoud, { date: D('2026-09-26'), category: 'equipment', description: 'إصلاح ماكينة الدراس', amount: 3200, paidTo: 'ورشة الميكانيكا' }],
    [farm1, owner, { date: D('2026-10-02'), category: 'other', description: 'رسوم تراخيص وري', amount: 900 }],
    [farm2, sara, { date: D('2026-12-06'), category: 'labor', description: 'عمالة جمع الخيار', amount: 4200, paidTo: 'مقاول عمالة' }],
    [farm2, sara, { date: D('2026-11-18'), category: 'fertilizer', description: 'سماد NPK (15 شيكارة)', amount: 17250, paidTo: 'شركة أسمدة' }],
    [farm2, sara, { date: D('2026-09-24'), category: 'seeds', description: 'تقاوي طماطم هجين', amount: 19200, paidTo: 'شركة تقاوي' }],
    [farm2, sara, { date: D('2026-12-08'), category: 'pesticide', description: 'مبيد أمستار توب', amount: 1650, paidTo: 'محل المبيدات' }],
    [farm2, sara, { date: D('2026-11-02'), category: 'irrigation', description: 'تغيير نقاطات 3 أفدنة', amount: 3100, paidTo: 'مؤسسة الري الحديث' }],
    [farm2, sara, { date: D('2026-10-28'), category: 'equipment', description: 'صيانة ماكينة الرش', amount: 2800, paidTo: 'ورشة' }],
    [farm2, sara, { date: D('2026-11-25'), category: 'transport', description: 'نقل محصول للسوق', amount: 1200, paidTo: 'سائق' }],
    [farm2, owner, { date: D('2026-10-10'), category: 'other', description: 'مصاريف إدارية', amount: 650 }]
  ];
  for (const [farm, who, data] of expenses) {
    await Expense.create({ farm: farm._id, createdBy: who._id, ...data });
    log(farm, who, 'create', 'expense', 'مصروف: ' + data.description, data.date);
  }

  const revenues = [
    [farm1, owner, { date: D('2026-09-30'), crop: 'ذرة', quantity: 12, unit: 'طن', unitPrice: 9000, amount: 108000, buyer: 'تاجر أعلاف' }],
    [farm1, owner, { date: D('2026-11-05'), crop: 'برسيم', quantity: 45, unit: 'طن', unitPrice: 1500, amount: 67500, buyer: 'مزرعة ألبان' }],
    [farm1, owner, { date: D('2026-12-10'), crop: 'قمح', quantity: 18, unit: 'طن', unitPrice: 11000, amount: 198000, buyer: 'مطحن الزقازيق' }],
    [farm2, sara, { date: D('2026-11-22'), crop: 'خيار', quantity: 12, unit: 'طن', unitPrice: 8000, amount: 96000, buyer: 'سوق الجملة' }],
    [farm2, sara, { date: D('2026-12-09'), crop: 'طماطم', quantity: 30, unit: 'طن', unitPrice: 6500, amount: 195000, buyer: 'تاجر تصدير' }]
  ];
  for (const [farm, who, data] of revenues) {
    await Revenue.create({ farm: farm._id, createdBy: who._id, ...data });
    log(farm, who, 'create', 'revenue', 'إيراد: ' + data.crop, data.date);
  }

  const visits = [
    [farm1, mahmoud, { date: D('2026-12-03'), purpose: 'متابعة رشة الصدأ الأصفر', observations: 'إصابات خفيفة على الأوراق السفلية في القطاع الشمالي.', actions: 'رش تلت 25% EC بمعدل 0.5 لتر/فدان.', recommendations: 'إعادة الفحص بعد ١٠ أيام، وعدم الحصاد قبل ٢١ يوماً.', durationHours: 3, nextVisitDate: D('2026-12-17') }],
    [farm1, mahmoud, { date: D('2026-11-20'), purpose: 'جولة أسبوعية وتسميد', observations: 'البرسيم في حالة جيدة، القمح متأخر أسبوعاً في القطاع الجنوبي.', actions: 'تسميد يوريا ٢ شيكارة/فدان.', recommendations: 'زيادة مياه الري للقطاع الجنوبي.', durationHours: 4, nextVisitDate: D('2026-11-27') }],
    [farm1, mahmoud, { date: D('2026-10-22'), purpose: 'فحص محطة الري', observations: 'الطلمبة كانت تفقد ضغطاً.', actions: 'تغيير الطلمبة وتجربة الشبكة.', recommendations: 'صيانة دورية كل شهرين.', durationHours: 5 }],
    [farm1, mahmoud, { date: D('2026-09-26'), purpose: 'متابعة حصاد الذرة', observations: 'إنتاجية ٤ طن/فدان.', actions: 'متابعة الدراس والنقل للمخزن.', recommendations: 'تخزين بعيد عن الرطوبة.', durationHours: 6 }],
    [farm2, sara, { date: D('2026-12-08'), purpose: 'متابعة البياض الدقيقي في الطماطم', observations: 'بقع بيضاء على ١٥٪ من النباتات في البيت الثاني.', actions: 'رش أمستار توب 0.25 لتر/فدان.', recommendations: 'تهوية أفضل ورش وقائي بعد أسبوع.', durationHours: 3, nextVisitDate: D('2026-12-16') }],
    [farm2, sara, { date: D('2026-11-28'), purpose: 'فحص العنكبوت الأحمر', observations: 'إصابة متوسطة على الخيار.', actions: 'رش أباميكتين.', recommendations: 'رش متبادل لتجنب المقاومة.', durationHours: 3, nextVisitDate: D('2026-12-06') }],
    [farm2, sara, { date: D('2026-11-15'), purpose: 'برنامج وقاية الطماطم', observations: 'بداية ندوة مبكرة.', actions: 'رش كوبرافيت 1.5 كجم/فدان.', recommendations: 'تقليل الرطوبة حول النباتات.', durationHours: 4 }],
    [farm2, sara, { date: D('2026-11-02'), purpose: 'صيانة شبكة التنقيط', observations: 'نقاطات مسدودة في ٣ أفدنة.', actions: 'تغيير النقاطات وتنظيف الفلاتر.', recommendations: 'غسيل الشبكة كل أسبوعين.', durationHours: 5 }]
  ];
  for (const [farm, eng, data] of visits) {
    await Visit.create({ farm: farm._id, engineer: eng._id, createdBy: eng._id, ...data });
    log(farm, eng, 'create', 'visit', 'زيارة: ' + data.purpose, data.date);
  }

  log(farm1, owner, 'create', 'farm', 'أنشأ مزرعة مزرعة النيل', D('2026-09-01'));
  log(farm2, owner, 'create', 'farm', 'أنشأ مزرعة مزرعة الوادي', D('2026-09-01'));
  log(farm1, owner, 'create', 'assignment', 'أسند مزرعة مزرعة النيل إلى محمود عبد الرحمن', D('2026-09-02'));
  log(farm2, owner, 'create', 'assignment', 'أسند مزرعة مزرعة الوادي إلى سارة فؤاد', D('2026-09-02'));
  await Activity.insertMany(activity);

  await seedModules({ farm1, farm2, mahmoud, sara });
  console.log('[seed] done: 1 owner, 2 engineers, 2 farms');
}
