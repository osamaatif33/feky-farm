import { EN } from './i18n.dict.js';

export let LANG = 'ar';
export function setLibLang(l) { LANG = l; }
export const tr = (x) => (LANG === 'en' ? (EN[x] || x) : x);

const nf = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 1 });

export const money = (n) => (LANG === 'en' ? new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0)) + ' EGP' : nf.format(Math.round(Number(n) || 0)) + ' ج.م');
export const num = (n) => (LANG === 'en' ? new Intl.NumberFormat('en-US').format(Number(n) || 0) : nf.format(Number(n) || 0));
export const num1 = (n) => (LANG === 'en' ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(Number(n) || 0) : nf1.format(Number(n) || 0));

export const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat(LANG === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(dt);
};
export const fmtShort = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat(LANG === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(dt);
};
export const isoDay = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export const EXPENSE_CATEGORIES = {
  labor: 'عمالة', seeds: 'تقاوي', fertilizer: 'أسمدة', pesticide: 'مبيدات',
  equipment: 'معدات', irrigation: 'ري', transport: 'نقل', other: 'أخرى'
};
export const WAREHOUSE_CATEGORIES = {
  tool: 'أدوات ومعدات', material: 'مواد', fertilizer: 'أسمدة', seed: 'تقاوي', pesticide: 'مبيدات', other: 'أخرى'
};
export const INVENTORY_CATEGORIES = { seed: 'تقاوي', fertilizer: 'أسمدة', pesticide: 'مبيدات', feed: 'علف', part: 'قطع غيار', other: 'أخرى' };

export const CROP_STATUS = { growing: 'نمو', flowering: 'إزهار', harvest: 'حصاد', done: 'منتهي' };

export const SECTIONS = [
  { key: 'pesticides', title: 'المبيدات', dateField: 'applicationDate' },
  { key: 'warehouse', title: 'المخزن', dateField: 'createdAt' },
  { key: 'expenses', title: 'المصاريف', dateField: 'date' },
  { key: 'revenues', title: 'الإيرادات', dateField: 'date' },
  { key: 'visits', title: 'الزيارات', dateField: 'date' }
];

export const ENTRY_FORMS = {
  pesticides: {
    title: 'إضافة رشة مبيد',
    fields: [
      { name: 'productName', label: 'اسم المبيد', type: 'text', required: true },
      { name: 'activeIngredient', label: 'المادة الفعالة', type: 'text' },
      { name: 'targetPest', label: 'الآفة المستهدفة', type: 'text' },
      { name: 'doseAmount', label: 'معدل الجرعة', type: 'number', step: '0.01' },
      { name: 'doseUnit', label: 'وحدة الجرعة', type: 'select', options: ['لتر/فدان', 'كجم/فدان', 'مل/لتر ماء', 'جم/فدان'] },
      { name: 'areaFeddan', label: 'المساحة المعالجة (فدان)', type: 'number', step: '0.5' },
      { name: 'safetyPeriodDays', label: 'فترة الأمان (يوم)', type: 'number' },
      { name: 'applicationDate', label: 'تاريخ الرش', type: 'date', required: true },
      { name: 'harvestDate', label: 'تاريخ الحصاد', type: 'date' },
      { name: 'cost', label: 'التكلفة (ج.م)', type: 'number' },
      { name: 'notes', label: 'ملاحظات', type: 'textarea' }
    ]
  },
  warehouse: {
    title: 'إضافة صنف للمخزن',
    fields: [
      { name: 'name', label: 'اسم الصنف', type: 'text', required: true },
      { name: 'category', label: 'التصنيف', type: 'select', options: Object.keys(WAREHOUSE_CATEGORIES), labels: WAREHOUSE_CATEGORIES },
      { name: 'quantity', label: 'الكمية', type: 'number' },
      { name: 'unit', label: 'الوحدة', type: 'select', options: ['قطعة', 'كجم', 'لتر', 'شيكارة', 'متر', 'علبة'] },
      { name: 'minQuantity', label: 'حد التنبيه', type: 'number' },
      { name: 'unitPrice', label: 'سعر الوحدة (ج.م)', type: 'number' },
      { name: 'supplier', label: 'المورد', type: 'text' },
      { name: 'notes', label: 'ملاحظات', type: 'textarea' }
    ]
  },
  expenses: {
    title: 'إضافة مصروف',
    fields: [
      { name: 'date', label: 'التاريخ', type: 'date', required: true },
      { name: 'category', label: 'البند', type: 'select', options: Object.keys(EXPENSE_CATEGORIES), labels: EXPENSE_CATEGORIES },
      { name: 'description', label: 'الوصف', type: 'text', required: true },
      { name: 'amount', label: 'المبلغ (ج.م)', type: 'number', required: true },
      { name: 'paidTo', label: 'مدفوع لـ', type: 'text' }
    ]
  },
  revenues: {
    title: 'إضافة إيراد',
    fields: [
      { name: 'date', label: 'التاريخ', type: 'date', required: true },
      { name: 'crop', label: 'المحصول', type: 'text', required: true },
      { name: 'quantity', label: 'الكمية', type: 'number' },
      { name: 'unit', label: 'الوحدة', type: 'select', options: ['طن', 'كجم', 'شيكارة', 'قنطار'] },
      { name: 'unitPrice', label: 'سعر الوحدة (ج.م)', type: 'number' },
      { name: 'amount', label: 'الإجمالي (ج.م)', type: 'number', required: true },
      { name: 'buyer', label: 'المشتري', type: 'text' }
    ]
  },
  visits: {
    title: 'تسجيل زيارة',
    fields: [
      { name: 'date', label: 'تاريخ الزيارة', type: 'date', required: true },
      { name: 'purpose', label: 'الغرض', type: 'text' },
      { name: 'observations', label: 'الملاحظات الميدانية', type: 'textarea' },
      { name: 'actions', label: 'ما تم تنفيذه', type: 'textarea' },
      { name: 'recommendations', label: 'التوصيات', type: 'textarea' },
      { name: 'durationHours', label: 'المدة (ساعة)', type: 'number', step: '0.5' },
      { name: 'nextVisitDate', label: 'الزيارة القادمة', type: 'date' }
    ]
  }
};

export const today = () => new Date().toISOString().slice(0, 10);
