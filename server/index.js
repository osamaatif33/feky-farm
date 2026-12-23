import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { connectDb } from './db.js';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { User, Farm, Pesticide, WarehouseItem, Expense, Revenue, Visit, Activity, Audit, InventoryItem, StockMovement, Purchase, Worker, Attendance, PayrollAdj, Invoice, Photo, Message, Notification } from './models.js';
import { mountModules, farmModules, payrollFor, monthKey } from './modules.js';
import { mountPhotos } from './photos.js';
import { mountChat, attachSocket, createNotifier } from './chat.js';

const MODELS = { Farm, User, InventoryItem, StockMovement, Purchase, Worker, Attendance, PayrollAdj, Invoice, Photo };
import { seed } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'feky-dev-secret');
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('[fatal] JWT_SECRET must be set in the environment (min 32 chars)');
  process.exit(1);
}
const ACCESS_TTL = '30m';
const REFRESH_TTL = '30d';

app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

// منع Prototype pollution: نرفض أي مفتاح خطير في الـbody
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function hasDangerousKeys(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 8) return false;
  for (const k of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(k)) return true;
    if (hasDangerousKeys(value[k], depth + 1)) return true;
  }
  return false;
}
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object' && hasDangerousKeys(req.body)) {
    return res.status(400).json({ error: 'طلب غير صحيح' });
  }
  next();
});
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'no-referrer' }
}));

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    let ok = ALLOWED_ORIGINS.includes(origin);
    if (!ok) {
      try { ok = new URL(origin).host === req.headers.host; } catch { ok = false; }
    }
    if (!ok) return res.status(403).json({ error: 'مصدر الطلب غير مسموح' });
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'محاولات دخول كثيرة جداً، حاول بعد ١٥ دقيقة' }
});
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false,
  message: { error: 'طلبات كثيرة جداً، حاول بعد قليل' }
});
app.use('/api/auth/login', authLimiter);
app.use('/api', apiLimiter);

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const publicUser = (u) => ({
  id: String(u._id), name: u.name, email: u.email, role: u.role,
  phone: u.phone || '', title: u.title || '', specialty: u.specialty || '', bio: u.bio || '',
  avatarUrl: u.avatar && u.avatar.data ? '/api/users/' + String(u._id) + '/avatar?v=' + new Date(u.avatar.updatedAt || u.updatedAt || Date.now()).getTime() : null,
  prefs: { theme: (u.prefs && u.prefs.theme) || 'light', lang: (u.prefs && u.prefs.lang) || 'ar' }
});

const signAccess = (u) => jwt.sign({ sub: String(u._id), tv: u.tokenVersion || 0, typ: 'access' }, JWT_SECRET, { expiresIn: ACCESS_TTL, algorithm: 'HS256' });
const signRefresh = (u) => jwt.sign({ sub: String(u._id), tv: u.tokenVersion || 0, typ: 'refresh' }, JWT_SECRET, { expiresIn: REFRESH_TTL, algorithm: 'HS256' });
// Compared against when the email is unknown, so login timing does not reveal account existence.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);
const issueTokens = (u) => ({ token: signAccess(u), refreshToken: signRefresh(u) });

const authRequired = wrap(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const t = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!t) return res.status(401).json({ error: 'مطلوب تسجيل الدخول' });
  let payload;
  try { payload = jwt.verify(t, JWT_SECRET, { algorithms: ['HS256'] }); } catch { return res.status(401).json({ error: 'انتهت الجلسة، سجّل الدخول من جديد' }); }
  if (payload.typ !== 'access') return res.status(401).json({ error: 'نوع التوكن غير صحيح' });
  const user = await User.findById(payload.sub);
  if (!user || user.active === false) return res.status(401).json({ error: 'الحساب غير متاح' });
  if ((user.tokenVersion || 0) !== (payload.tv || 0)) return res.status(401).json({ error: 'انتهت الجلسة، سجّل الدخول من جديد' });
  req.user = user;
  next();
});

const ownerOnly = (req, res, next) => {
  if (req.user.role !== 'owner') return res.status(403).json({ error: 'هذه العملية لصاحب المزرعة فقط' });
  next();
};

// Engineers an owner may see/manage: ones he created, plus ones assigned to his farms.
async function ownerEngineerIds(ownerId) {
  const [farms, created] = await Promise.all([
    Farm.find({ owner: ownerId }).select('engineers').lean(),
    User.find({ role: 'engineer', createdBy: ownerId }).select('_id').lean()
  ]);
  const ids = new Set(created.map((u) => String(u._id)));
  for (const f of farms) for (const e of f.engineers || []) ids.add(String(e));
  return [...ids];
}

async function canManageEngineer(owner, engineer) {
  if (engineer.createdBy && String(engineer.createdBy) === String(owner._id)) return true;
  return !!(await Farm.exists({ owner: owner._id, engineers: engineer._id }));
}

async function audit(req, action, detail, actor) {
  try {
    await Audit.create({
      actor: actor ? actor._id : undefined,
      actorName: actor ? actor.name : '',
      action,
      detail: String(detail || '').slice(0, 500),
      ip: String(req.ip || '').slice(0, 60),
      ua: String(req.headers['user-agent'] || '').slice(0, 200)
    });
  } catch (e) {
    console.error('[audit]', e.message);
  }
}

async function logActivity(req, farmId, action, entity, summary) {
  await Activity.create({
    farm: farmId || null,
    actor: req.user._id,
    actorName: req.user.name,
    actorRole: req.user.role,
    action, entity, summary
  });
}

const farmAccess = wrap(async (req, res, next) => {
  const id = req.params.farmId || req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'معرّف المزرعة غير صحيح' });
  const farm = await Farm.findById(id).populate('engineers', 'name email title specialty phone');
  if (!farm) return res.status(404).json({ error: 'المزرعة غير موجودة' });
  const isOwner = String(farm.owner) === String(req.user._id);
  const isEngineer = farm.engineers.some((e) => String(e._id) === String(req.user._id));
  if (!isOwner && !isEngineer) return res.status(403).json({ error: 'لا تملك صلاحية على هذه المزرعة' });
  req.farm = farm;
  req.isFarmOwner = isOwner;
  next();
});

const NUMBER_FIELDS = {
  pesticides: ['doseAmount', 'areaFeddan', 'safetyPeriodDays', 'cost'],
  warehouse: ['quantity', 'minQuantity', 'unitPrice'],
  expenses: ['amount'],
  revenues: ['quantity', 'unitPrice', 'amount'],
  visits: ['durationHours']
};
const DATE_FIELDS = {
  pesticides: ['applicationDate', 'harvestDate'],
  warehouse: [],
  expenses: ['date'],
  revenues: ['date'],
  visits: ['date', 'nextVisitDate']
};

const pick = (body, fields) => {
  const out = {};
  for (const f of fields) {
    if (body[f] === undefined || body[f] === null || body[f] === '') continue;
    let v = body[f];
    if (typeof v === 'string') {
      v = v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 2000);
      if (!v) continue;
    }
    out[f] = v;
  }
  return out;
};

function validateEntry(kind, data) {
  for (const f of NUMBER_FIELDS[kind] || []) {
    if (data[f] === undefined) continue;
    const n = Number(data[f]);
    if (!Number.isFinite(n) || n < 0 || n > 1e9) return 'قيمة غير صحيحة في الحقل: ' + f;
    data[f] = n;
  }
  for (const f of DATE_FIELDS[kind] || []) {
    if (data[f] === undefined) continue;
    const d = new Date(data[f]);
    if (Number.isNaN(d.getTime())) return 'تاريخ غير صحيح في الحقل: ' + f;
    data[f] = d;
  }
  return null;
}

const ENTRIES = {
  pesticides: {
    model: Pesticide, entity: 'pesticide', label: 'مبيد', dateField: 'applicationDate',
    fields: ['productName', 'activeIngredient', 'targetPest', 'doseAmount', 'doseUnit', 'areaFeddan', 'safetyPeriodDays', 'applicationDate', 'harvestDate', 'cost', 'notes'],
    required: ['productName', 'applicationDate'],
    describe: (d) => d.productName,
    name: (d) => d.productName
  },
  warehouse: {
    model: WarehouseItem, entity: 'warehouse', label: 'صنف مخزن', dateField: 'createdAt',
    fields: ['name', 'category', 'quantity', 'unit', 'minQuantity', 'unitPrice', 'supplier', 'notes'],
    required: ['name'],
    describe: (d) => d.name,
    name: (d) => d.name
  },
  expenses: {
    model: Expense, entity: 'expense', label: 'مصروف', dateField: 'date',
    fields: ['date', 'category', 'description', 'amount', 'paidTo'],
    required: ['date', 'description', 'amount'],
    describe: (d) => d.description,
    name: (d) => d.description
  },
  revenues: {
    model: Revenue, entity: 'revenue', label: 'إيراد', dateField: 'date',
    fields: ['date', 'crop', 'quantity', 'unit', 'unitPrice', 'amount', 'buyer'],
    required: ['date', 'crop', 'amount'],
    describe: (d) => d.crop,
    name: (d) => d.crop
  },
  visits: {
    model: Visit, entity: 'visit', label: 'زيارة', dateField: 'date',
    fields: ['date', 'purpose', 'observations', 'actions', 'recommendations', 'durationHours', 'nextVisitDate'],
    required: ['date'],
    describe: (d) => d.purpose || 'زيارة ميدانية',
    name: (d) => d.purpose || 'زيارة'
  }
};

const dateRange = (field, from, to) => {
  const q = {};
  if (from || to) {
    q[field] = {};
    if (from) q[field].$gte = new Date(from);
    if (to) q[field].$lte = new Date(to);
  }
  return q;
};

for (const [kind, cfg] of Object.entries(ENTRIES)) {
  app.get('/api/farms/:farmId/' + kind, authRequired, farmAccess, wrap(async (req, res) => {
    const q = { farm: req.farm._id, ...dateRange(cfg.dateField, req.query.from, req.query.to) };
    const items = await cfg.model.find(q).sort({ [cfg.dateField]: -1 }).limit(500).lean();
    res.json({ items });
  }));

  app.post('/api/farms/:farmId/' + kind, authRequired, farmAccess, wrap(async (req, res) => {
    const data = pick(req.body, cfg.fields);
    for (const r of cfg.required) {
      if (data[r] === undefined) return res.status(400).json({ error: 'الحقل المطلوب ناقص: ' + r });
    }
    const bad = validateEntry(kind, data);
    if (bad) return res.status(400).json({ error: bad });
    const doc = { farm: req.farm._id, createdBy: req.user._id, ...data };
    if (kind === 'pesticides' || kind === 'visits') {
      const assigned = mongoose.isValidObjectId(req.body.engineer)
        && req.farm.engineers.some((e) => String(e._id) === String(req.body.engineer));
      doc.engineer = req.user.role === 'engineer' ? req.user._id : (assigned ? req.body.engineer : undefined);
    }
    if (kind === 'warehouse') doc.updatedBy = req.user._id;
    const created = await cfg.model.create(doc);
    await logActivity(req, req.farm._id, 'create', cfg.entity, cfg.label + ': ' + cfg.describe(created));
    if (req.user.role === 'engineer') {
      await notify({
        userId: req.farm.owner,
        type: 'report',
        title: 'تقرير جديد من ' + req.user.name,
        body: cfg.label + ': ' + cfg.describe(created) + ' — ' + req.farm.name,
        link: '/farms/' + String(req.farm._id),
        refId: String(created._id),
        farm: req.farm._id,
        actorName: req.user.name
      });
    }
    res.status(201).json({ item: created });
  }));

  app.put('/api/' + kind + '/:id', authRequired, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'معرّف غير صحيح' });
    const entry = await cfg.model.findById(req.params.id);
    if (!entry) return res.status(404).json({ error: 'السجل غير موجود' });
    const farm = await Farm.findById(entry.farm);
    if (!farm) return res.status(404).json({ error: 'المزرعة غير موجودة' });
    const isOwner = String(farm.owner) === String(req.user._id);
    const isEngineer = farm.engineers.some((e) => String(e) === String(req.user._id));
    if (!isOwner && !isEngineer) return res.status(403).json({ error: 'لا تملك صلاحية على هذا السجل' });
    const data = pick(req.body, cfg.fields);
    const bad = validateEntry(kind, data);
    if (bad) return res.status(400).json({ error: bad });
    Object.assign(entry, data);
    if (kind === 'warehouse') entry.updatedBy = req.user._id;
    await entry.save();
    await logActivity(req, farm._id, 'update', cfg.entity, cfg.label + ': تعديل ' + cfg.name(entry));
    res.json({ item: entry });
  }));

  app.delete('/api/' + kind + '/:id', authRequired, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'معرّف غير صحيح' });
    const entry = await cfg.model.findById(req.params.id);
    if (!entry) return res.status(404).json({ error: 'السجل غير موجود' });
    const farm = await Farm.findById(entry.farm);
    if (!farm) return res.status(404).json({ error: 'المزرعة غير موجودة' });
    const isOwner = String(farm.owner) === String(req.user._id);
    if (!isOwner) return res.status(403).json({ error: 'الحذف لصاحب المزرعة فقط' });
    await entry.deleteOne();
    await logActivity(req, farm._id, 'delete', cfg.entity, cfg.label + ': حذف ' + cfg.name(entry));
    await audit(req, 'delete_entry', cfg.entity + ': ' + cfg.name(entry), req.user);
    res.json({ ok: true });
  }));
}

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'أدخل البريد وكلمة المرور' });
  const user = await User.findOne({ email });
  const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !passwordOk) {
    await audit(req, 'login_failed', email, user || null);
    if (user) {
      const since = new Date(Date.now() - 15 * 60 * 1000);
      const fails = await Audit.countDocuments({ action: 'login_failed', detail: email, at: { $gte: since } });
      if (fails === 5) {
        await notify({
          userId: user._id,
          type: 'security',
          title: 'محاولات دخول فاشلة على حسابك',
          body: '٥ محاولات دخول فاشلة على ' + email + ' في آخر ١٥ دقيقة',
          link: '/profile',
          refId: '',
          actorName: 'النظام'
        }).catch(() => null);
      }
    }
    return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
  }
  if (user.active === false) return res.status(403).json({ error: 'الحساب موقوف' });
  await audit(req, 'login_success', email, user);
  res.json({ ...issueTokens(user), user: publicUser(user) });
}));

app.get('/api/auth/me', authRequired, (req, res) => res.json({ user: publicUser(req.user) }));

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false,
  message: { error: 'محاولات تجديد كثيرة، حاول بعد قليل' }
});

app.post('/api/auth/refresh', refreshLimiter, wrap(async (req, res) => {
  const raw = String(req.body.refreshToken || '');
  if (!raw) return res.status(401).json({ error: 'مطلوب توكن التجديد' });
  let payload;
  try { payload = jwt.verify(raw, JWT_SECRET, { algorithms: ['HS256'] }); } catch { return res.status(401).json({ error: 'انتهت الجلسة، سجّل الدخول من جديد' }); }
  if (payload.typ !== 'refresh') return res.status(401).json({ error: 'نوع التوكن غير صحيح' });
  const user = await User.findById(payload.sub);
  if (!user || user.active === false) return res.status(401).json({ error: 'الحساب غير متاح' });
  if ((user.tokenVersion || 0) !== (payload.tv || 0)) return res.status(401).json({ error: 'انتهت الجلسة، سجّل الدخول من جديد' });
  res.json({ ...issueTokens(user), user: publicUser(user) });
}));

app.get('/api/auth/prefs', authRequired, (req, res) => {
  res.json({ prefs: { theme: (req.user.prefs && req.user.prefs.theme) || 'light', lang: (req.user.prefs && req.user.prefs.lang) || 'ar' } });
});

app.put('/api/auth/prefs', authRequired, wrap(async (req, res) => {
  const theme = req.body.theme === 'dark' ? 'dark' : req.body.theme === 'light' ? 'light' : null;
  const lang = req.body.lang === 'en' ? 'en' : req.body.lang === 'ar' ? 'ar' : null;
  if (!theme && !lang) return res.status(400).json({ error: 'قيم غير صحيحة' });
  const next = {
    theme: theme || (req.user.prefs && req.user.prefs.theme) || 'light',
    lang: lang || (req.user.prefs && req.user.prefs.lang) || 'ar'
  };
  req.user.prefs = next;
  await req.user.save();
  res.json({ prefs: next });
}));

app.post('/api/auth/password', authRequired, wrap(async (req, res) => {
  const current = String(req.body.currentPassword || '');
  const next = String(req.body.newPassword || '');
  if (next.length < 8) return res.status(400).json({ error: 'كلمة المرور الجديدة ٨ أحرف على الأقل' });
  if (!(await bcrypt.compare(current, req.user.passwordHash))) return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  req.user.passwordHash = await bcrypt.hash(next, 12);
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  await audit(req, 'password_changed', '', req.user);
  res.json({ ok: true, ...issueTokens(req.user) });
}));

app.get('/api/farms', authRequired, wrap(async (req, res) => {
  const filter = req.user.role === 'owner' ? { owner: req.user._id } : { engineers: req.user._id };
  const farms = await Farm.find(filter).populate('engineers', 'name title').sort({ createdAt: -1 }).lean();
  const ids = farms.map((f) => f._id);
  const [exp, rev, vis] = await Promise.all([
    Expense.aggregate([{ $match: { farm: { $in: ids } } }, { $group: { _id: '$farm', total: { $sum: '$amount' } } }]),
    Revenue.aggregate([{ $match: { farm: { $in: ids } } }, { $group: { _id: '$farm', total: { $sum: '$amount' } } }]),
    Visit.aggregate([{ $match: { farm: { $in: ids } } }, { $group: { _id: '$farm', count: { $sum: 1 }, last: { $max: '$date' } } }])
  ]);
  const map = (arr, key) => Object.fromEntries(arr.map((r) => [String(r._id), r[key]]));
  const expMap = map(exp, 'total'), revMap = map(rev, 'total'), visMap = Object.fromEntries(vis.map((r) => [String(r._id), r]));
  res.json({
    farms: farms.map((f) => ({
      ...f,
      stats: {
        expenses: expMap[String(f._id)] || 0,
        revenue: revMap[String(f._id)] || 0,
        visits: (visMap[String(f._id)] || {}).count || 0,
        lastVisit: (visMap[String(f._id)] || {}).last || null
      }
    }))
  });
}));

app.post('/api/farms', authRequired, ownerOnly, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'اسم المزرعة مطلوب' });
  const farm = await Farm.create({
    name,
    owner: req.user._id,
    governorate: req.body.governorate || '',
    areaFeddan: Number(req.body.areaFeddan) || 0,
    soilType: req.body.soilType || '',
    waterSource: req.body.waterSource || '',
    establishedYear: Number(req.body.establishedYear) || undefined,
    description: req.body.description || '',
    produce: req.body.produce || '',
    notes: req.body.notes || '',
    crops: Array.isArray(req.body.crops) ? req.body.crops.slice(0, 20) : [],
    engineers: Array.isArray(req.body.engineers) ? req.body.engineers.filter((x) => mongoose.isValidObjectId(x)) : []
  });
  await logActivity(req, farm._id, 'create', 'farm', 'أنشأ مزرعة ' + farm.name);
  res.status(201).json({ farm });
}));

app.get('/api/farms/:id', authRequired, farmAccess, wrap(async (req, res) => {
  const farm = await Farm.findById(req.farm._id).populate('engineers', 'name email title specialty phone').populate('owner', 'name email phone').lean();
  const id = farm._id;
  const [exp, rev, visits, pest, stock, purch, payroll] = await Promise.all([
    Expense.aggregate([{ $match: { farm: id } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Revenue.aggregate([{ $match: { farm: id } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Visit.countDocuments({ farm: id }),
    Pesticide.aggregate([{ $match: { farm: id } }, { $group: { _id: null, total: { $sum: '$cost' } } }]),
    InventoryItem.aggregate([{ $match: { farm: id } }, { $group: { _id: null, value: { $sum: { $multiply: ['$quantity', '$unitPrice'] } }, count: { $sum: 1 } } }]),
    Purchase.aggregate([{ $match: { farm: id } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    payrollFor(MODELS, id, monthKey())
  ]);
  const expensesTotal = (exp[0] || {}).total || 0;
  const revenueTotal = (rev[0] || {}).total || 0;
  const pesticideTotal = (pest[0] || {}).total || 0;
  const purchasesTotal = (purch[0] || {}).total || 0;
  const payrollTotal = payroll.reduce((a, p) => a + (Number(p.net) || 0), 0);
  const totalCosts = expensesTotal + pesticideTotal + purchasesTotal + payrollTotal;
  res.json({
    farm,
    canEdit: req.isFarmOwner,
    totals: {
      expenses: expensesTotal,
      revenue: revenueTotal,
      visits: visits || 0,
      pesticideCost: pesticideTotal,
      purchasesTotal,
      payrollDue: payrollTotal,
      totalCosts,
      net: revenueTotal - totalCosts,
      warehouseValue: (stock[0] || {}).value || 0,
      warehouseCount: (stock[0] || {}).count || 0
    }
  });
}));

app.put('/api/farms/:id', authRequired, farmAccess, ownerOnly, wrap(async (req, res) => {
  const fields = ['name', 'governorate', 'soilType', 'waterSource', 'description', 'produce', 'notes'];
  const data = pick(req.body, fields);
  if (req.body.areaFeddan !== undefined) data.areaFeddan = Number(req.body.areaFeddan) || 0;
  if (req.body.establishedYear !== undefined) data.establishedYear = Number(req.body.establishedYear) || undefined;
  if (Array.isArray(req.body.crops)) data.crops = req.body.crops.slice(0, 20);
  Object.assign(req.farm, data);
  await req.farm.save();
  await logActivity(req, req.farm._id, 'update', 'farm', 'عدّل بيانات مزرعة ' + req.farm.name);
  res.json({ farm: req.farm });
}));

app.delete('/api/farms/:id', authRequired, farmAccess, ownerOnly, wrap(async (req, res) => {
  const id = req.farm._id;
  await Promise.all([
    Pesticide.deleteMany({ farm: id }), WarehouseItem.deleteMany({ farm: id }),
    Expense.deleteMany({ farm: id }), Revenue.deleteMany({ farm: id }), Visit.deleteMany({ farm: id })
  ]);
  await audit(req, 'farm_deleted', req.farm.name, req.user);
  await req.farm.deleteOne();
  res.json({ ok: true });
}));

app.post('/api/farms/:id/engineers', authRequired, farmAccess, ownerOnly, wrap(async (req, res) => {
  const engineerId = req.body.engineerId;
  if (!mongoose.isValidObjectId(engineerId)) return res.status(400).json({ error: 'اختر مهندساً صحيحاً' });
  const engineer = await User.findOne({ _id: engineerId, role: 'engineer' });
  if (!engineer) return res.status(404).json({ error: 'المهندس غير موجود' });
  if (!req.farm.engineers.some((e) => String(e._id) === String(engineerId))) {
    req.farm.engineers.push(engineer._id);
    await req.farm.save();
    await logActivity(req, req.farm._id, 'create', 'assignment', 'أسند مزرعة ' + req.farm.name + ' إلى ' + engineer.name);
    await audit(req, 'engineer_assigned', engineer.email + ' -> ' + req.farm.name, req.user);
    await notify({
      userId: req.user._id,
      type: 'assignment',
      title: 'تم إسناد مهندس',
      body: 'أسندت ' + req.farm.name + ' إلى ' + engineer.name,
      link: '/farms/' + String(req.farm._id),
      refId: String(engineer._id),
      farm: req.farm._id,
      actorName: req.user.name
    });
    await notify({
      userId: engineer._id,
      type: 'assignment',
      title: 'مزرعة جديدة مسندة إليك',
      body: 'تم إسنادك إلى ' + req.farm.name,
      link: '/farms/' + String(req.farm._id),
      refId: String(req.farm._id),
      farm: req.farm._id,
      actorName: req.user.name
    });
  }
  res.json({ farm: req.farm });
}));

app.delete('/api/farms/:id/engineers/:engineerId', authRequired, farmAccess, ownerOnly, wrap(async (req, res) => {
  const engineer = await User.findById(req.params.engineerId);
  req.farm.engineers = req.farm.engineers.filter((e) => String(e._id) !== String(req.params.engineerId));
  await req.farm.save();
  await logActivity(req, req.farm._id, 'delete', 'assignment', 'أزال إسناد مزرعة ' + req.farm.name + (engineer ? ' من ' + engineer.name : ''));
  await audit(req, 'engineer_unassigned', (engineer ? engineer.email : '') + ' x ' + req.farm.name, req.user);
  res.json({ farm: req.farm });
}));

app.get('/api/farms/:id/activity', authRequired, farmAccess, wrap(async (req, res) => {
  const items = await Activity.find({ farm: req.farm._id }).sort({ at: -1 }).limit(200).lean();
  res.json({ items });
}));

app.get('/api/team/engineers', authRequired, ownerOnly, wrap(async (req, res) => {
  const engineerIds = await ownerEngineerIds(req.user._id);
  const engineers = await User.find({ _id: { $in: engineerIds }, role: 'engineer' }).sort({ createdAt: 1 }).lean();
  const farms = await Farm.find({ owner: req.user._id }).select('name engineers').lean();
  res.json({
    engineers: engineers.map((e) => ({
      ...publicUser(e),
      active: e.active !== false,
      farms: farms.filter((f) => (f.engineers || []).some((x) => String(x) === String(e._id))).map((f) => ({ id: String(f._id), name: f.name }))
    })),
    farms: farms.map((f) => ({ id: String(f._id), name: f.name, engineers: (f.engineers || []).map(String) }))
  });
}));

app.post('/api/team/engineers', authRequired, ownerOnly, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || !email) return res.status(400).json({ error: 'الاسم والبريد مطلوبان' });
  if (password.length < 8) return res.status(400).json({ error: 'كلمة المرور ٨ أحرف على الأقل' });
  if (await User.findOne({ email })) return res.status(409).json({ error: 'البريد مستخدم بالفعل' });
  const engineer = await User.create({
    name, email, role: 'engineer', createdBy: req.user._id,
    passwordHash: await bcrypt.hash(password, 12),
    phone: req.body.phone || '', title: req.body.title || 'مهندس زراعي',
    specialty: req.body.specialty || '', bio: req.body.bio || ''
  });
  await logActivity(req, null, 'create', 'engineer', 'أضاف المهندس ' + engineer.name);
  await audit(req, 'engineer_created', engineer.email, req.user);
  res.status(201).json({ engineer: publicUser(engineer) });
}));

app.put('/api/team/engineers/:id', authRequired, ownerOnly, wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'معرّف غير صحيح' });
  const engineer = await User.findOne({ _id: req.params.id, role: 'engineer' });
  if (!engineer || !(await canManageEngineer(req.user, engineer))) return res.status(404).json({ error: 'المهندس غير موجود' });
  if (req.body.password && String(req.body.password).length < 8) return res.status(400).json({ error: 'كلمة المرور ٨ أحرف على الأقل' });
  for (const f of ['name', 'phone', 'title', 'specialty', 'bio']) if (req.body[f] !== undefined) engineer[f] = req.body[f];
  if (req.body.active !== undefined) engineer.active = !!req.body.active;
  if (req.body.password) engineer.passwordHash = await bcrypt.hash(String(req.body.password), 12);
  // Kill existing sessions on password reset or deactivation.
  if (req.body.password || engineer.active === false) engineer.tokenVersion = (engineer.tokenVersion || 0) + 1;
  await engineer.save();
  await logActivity(req, null, 'update', 'engineer', 'حدّث بيانات المهندس ' + engineer.name);
  res.json({ engineer: publicUser(engineer) });
}));

app.get('/api/engineer/me', authRequired, wrap(async (req, res) => {
  if (req.user.role !== 'engineer') return res.status(400).json({ error: 'هذه الصفحة للمهندسين فقط' });
  const farms = await Farm.find({ engineers: req.user._id }).populate('owner', 'name').lean();
  const farmIds = farms.map((f) => f._id);
  const [visits, pesticides, activity, expenses] = await Promise.all([
    Visit.find({ farm: { $in: farmIds }, engineer: req.user._id }).sort({ date: -1 }).limit(100).populate('farm', 'name').lean(),
    Pesticide.find({ farm: { $in: farmIds }, engineer: req.user._id }).sort({ applicationDate: -1 }).limit(100).populate('farm', 'name').lean(),
    Activity.find({ actor: req.user._id }).sort({ at: -1 }).limit(100).lean(),
    Expense.find({ farm: { $in: farmIds }, createdBy: req.user._id }).sort({ date: -1 }).limit(100).populate('farm', 'name').lean()
  ]);
  const hours = visits.reduce((a, v) => a + (Number(v.durationHours) || 0), 0);
  res.json({
    profile: publicUser(req.user),
    farms,
    visits, pesticides, activity, expenses,
    stats: {
      farms: farms.length,
      visits: visits.length,
      hours: Math.round(hours * 10) / 10,
      pesticides: pesticides.length,
      expensesLogged: expenses.length,
      expenseTotal: expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0),
      lastVisit: visits[0] ? visits[0].date : null
    }
  });
}));

async function farmReport(farm, from, to) {
  const [pesticides, warehouse, expenses, revenues, visits, activity] = await Promise.all([
    Pesticide.find({ farm: farm._id, ...dateRange('applicationDate', from, to) }).sort({ applicationDate: -1 }).lean(),
    InventoryItem.find({ farm: farm._id }).sort({ name: 1 }).lean(),
    Expense.find({ farm: farm._id, ...dateRange('date', from, to) }).sort({ date: -1 }).lean(),
    Revenue.find({ farm: farm._id, ...dateRange('date', from, to) }).sort({ date: -1 }).lean(),
    Visit.find({ farm: farm._id, ...dateRange('date', from, to) }).sort({ date: -1 }).populate('engineer', 'name').lean(),
    Activity.find({ farm: farm._id }).sort({ at: -1 }).limit(60).lean()
  ]);
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(x[f]) || 0), 0);
  const byCategory = (arr, f) => {
    const out = {};
    for (const x of arr) out[x[f]] = (out[x[f]] || 0) + (Number(x.amount) || 0);
    return out;
  };
  return {
    farm: { id: String(farm._id), name: farm.name, governorate: farm.governorate, areaFeddan: farm.areaFeddan, produce: farm.produce, soilType: farm.soilType, waterSource: farm.waterSource, crops: farm.crops, engineers: (farm.engineers || []).map((e) => e.name || String(e)) },
    pesticides, warehouse, expenses, revenues, visits, activity,
    totals: {
      revenue: sum(revenues, 'amount'),
      expenses: sum(expenses, 'amount'),
      net: sum(revenues, 'amount') - sum(expenses, 'amount'),
      pesticideCost: sum(pesticides, 'cost'),
      purchasesTotal: 0,
      payrollDue: 0,
      totalCosts: 0,
      warehouseValue: warehouse.reduce((a, x) => a + (Number(x.quantity) || 0) * (Number(x.unitPrice) || 0), 0),
      visits: visits.length,
      visitHours: visits.reduce((a, v) => a + (Number(v.durationHours) || 0), 0)
    },
    expenseByCategory: byCategory(expenses, 'category'),
    revenueByCrop: byCategory(revenues, 'crop')
  };
}

app.get('/api/farms/:farmId/duplicate-check', authRequired, farmAccess, wrap(async (req, res) => {
  const amount = Number(req.query.amount);
  if (!Number.isFinite(amount) || amount <= 0) return res.json({ matches: [] });
  const base = new Date(req.query.date || Date.now());
  const day = Number.isNaN(base.getTime()) ? new Date() : base;
  const from = new Date(day.getTime() - 7 * 86400000);
  const to = new Date(day.getTime() + 7 * 86400000);
  const lo = amount * 0.99;
  const hi = amount * 1.01;
  const [purchases, pesticides, expenses] = await Promise.all([
    Purchase.find({ farm: req.farm._id, date: { $gte: from, $lte: to }, total: { $gte: lo, $lte: hi } }).select('supplierName total date').limit(5).lean(),
    Pesticide.find({ farm: req.farm._id, applicationDate: { $gte: from, $lte: to }, cost: { $gte: lo, $lte: hi } }).select('productName cost applicationDate').limit(5).lean(),
    Expense.find({ farm: req.farm._id, date: { $gte: from, $lte: to }, amount: { $gte: lo, $lte: hi } }).select('description amount date').limit(5).lean()
  ]);
  const matches = [
    ...purchases.map((p) => ({ kind: 'purchase', label: 'فاتورة شراء من ' + (p.supplierName || 'مورد'), amount: p.total, date: p.date })),
    ...pesticides.map((p) => ({ kind: 'pesticide', label: 'رشة مبيد: ' + (p.productName || ''), amount: p.cost, date: p.applicationDate })),
    ...expenses.map((e) => ({ kind: 'expense', label: 'مصروف: ' + (e.description || ''), amount: e.amount, date: e.date }))
  ];
  res.json({ matches });
}));

app.get('/api/reports/farm/:id', authRequired, farmAccess, wrap(async (req, res) => {
  const data = await farmReport(req.farm, req.query.from, req.query.to);
  const modules = await farmModules(MODELS, req.farm._id, req.query.from, req.query.to);
  const purchasesTotal = modules.totals.purchasesTotal || 0;
  const payrollDue = modules.totals.payrollDue || 0;
  const totalCosts = data.totals.expenses + data.totals.pesticideCost + purchasesTotal + payrollDue;
  data.totals.purchasesTotal = purchasesTotal;
  data.totals.payrollDue = payrollDue;
  data.totals.totalCosts = totalCosts;
  data.totals.net = data.totals.revenue - totalCosts;
  res.json({ report: data, modules, range: { from: req.query.from || null, to: req.query.to || null } });
}));

app.get('/api/reports/owner', authRequired, ownerOnly, wrap(async (req, res) => {
  const { from, to } = req.query;
  const farms = await Farm.find({ owner: req.user._id }).populate('engineers', 'name').sort({ createdAt: 1 }).lean();
  const ids = farms.map((f) => f._id);
  const [expAgg, revAgg, pestAgg, visAgg, whAgg, actAgg, actByActor] = await Promise.all([
    Expense.aggregate([{ $match: { farm: { $in: ids }, ...dateRange('date', from, to) } }, { $group: { _id: '$farm', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Revenue.aggregate([{ $match: { farm: { $in: ids }, ...dateRange('date', from, to) } }, { $group: { _id: '$farm', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Pesticide.aggregate([{ $match: { farm: { $in: ids }, ...dateRange('applicationDate', from, to) } }, { $group: { _id: '$farm', total: { $sum: '$cost' }, count: { $sum: 1 } } }]),
    Visit.aggregate([{ $match: { farm: { $in: ids }, ...dateRange('date', from, to) } }, { $group: { _id: '$farm', count: { $sum: 1 } } }]),
    InventoryItem.aggregate([{ $match: { farm: { $in: ids } } }, { $group: { _id: '$farm', value: { $sum: { $multiply: ['$quantity', '$unitPrice'] } }, count: { $sum: 1 } } }]),
    Activity.find({ farm: { $in: ids } }).sort({ at: -1 }).limit(120).lean(),
    Activity.aggregate([{ $match: { farm: { $in: ids } } }, { $group: { _id: { name: '$actorName', role: '$actorRole' }, count: { $sum: 1 }, last: { $max: '$at' } } }, { $sort: { count: -1 } }])
  ]);
  const byId = (arr) => Object.fromEntries(arr.map((r) => [String(r._id), r]));
  const exp = byId(expAgg), rev = byId(revAgg), pest = byId(pestAgg), vis = byId(visAgg), wh = byId(whAgg);
  const moduleRows = [];
  const moduleById = {};
  for (const f of farms) {
    const m = await farmModules(MODELS, f._id, from, to);
    moduleRows.push({ id: String(f._id), name: f.name, ...m.totals });
    moduleById[String(f._id)] = m.totals;
  }
  const rows = farms.map((f) => {
    const k = String(f._id);
    const revenue = (rev[k] || {}).total || 0;
    const expenses = (exp[k] || {}).total || 0;
    const pesticideCost = (pest[k] || {}).total || 0;
    const mod = moduleById[k] || {};
    const purchasesTotal = mod.purchasesTotal || 0;
    const payrollDue = mod.payrollDue || 0;
    const totalCosts = expenses + pesticideCost + purchasesTotal + payrollDue;
    return {
      id: k, name: f.name, governorate: f.governorate, areaFeddan: f.areaFeddan,
      engineers: (f.engineers || []).map((e) => e.name),
      revenue, expenses, pesticideCost, purchasesTotal, payrollDue, totalCosts,
      net: revenue - totalCosts,
      pesticideCount: (pest[k] || {}).count || 0,
      visits: (vis[k] || {}).count || 0,
      warehouseValue: (wh[k] || {}).value || 0,
      warehouseCount: (wh[k] || {}).count || 0
    };
  });
  const modulesTotal = moduleRows.reduce((a, r) => ({
    inventoryValue: a.inventoryValue + r.inventoryValue,
    lowStockCount: a.lowStockCount + r.lowStockCount,
    purchasesTotal: a.purchasesTotal + r.purchasesTotal,
    paidTotal: a.paidTotal + r.paidTotal,
    unpaidTotal: a.unpaidTotal + r.unpaidTotal,
    payrollDue: a.payrollDue + r.payrollDue
  }), { inventoryValue: 0, lowStockCount: 0, purchasesTotal: 0, paidTotal: 0, unpaidTotal: 0, payrollDue: 0 });

  const total = rows.reduce((a, r) => ({
    revenue: a.revenue + r.revenue, expenses: a.expenses + r.expenses, net: a.net + r.net,
    pesticideCost: a.pesticideCost + r.pesticideCost, visits: a.visits + r.visits,
    purchasesTotal: a.purchasesTotal + r.purchasesTotal, payrollDue: a.payrollDue + r.payrollDue,
    totalCosts: a.totalCosts + r.totalCosts,
    area: a.area + (Number(r.areaFeddan) || 0), warehouseValue: a.warehouseValue + r.warehouseValue
  }), { revenue: 0, expenses: 0, net: 0, pesticideCost: 0, visits: 0, area: 0, warehouseValue: 0, purchasesTotal: 0, payrollDue: 0, totalCosts: 0 });
  res.json({
    owner: publicUser(req.user),
    range: { from: from || null, to: to || null },
    farms: rows,
    moduleRows,
    modulesTotal,
    totals: total,
    activity: actAgg,
    activityByActor: actByActor.map((a) => ({ name: (a._id || {}).name || 'غير معروف', role: (a._id || {}).role || '', count: a.count, last: a.last }))
  });
}));

app.get('/api/reports/engineer/:id', authRequired, wrap(async (req, res) => {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'معرّف غير صحيح' });
  if (req.user.role !== 'owner' && String(req.user._id) !== String(id)) return res.status(403).json({ error: 'غير مسموح' });
  const engineer = await User.findById(id).lean();
  if (!engineer) return res.status(404).json({ error: 'المهندس غير موجود' });
  if (req.user.role === 'owner' && String(req.user._id) !== String(id)
      && !(await canManageEngineer(req.user, engineer))) {
    return res.status(403).json({ error: 'غير مسموح' });
  }
  const farmFilter = req.user.role === 'owner' && String(req.user._id) !== String(id)
    ? { owner: req.user._id, engineers: engineer._id }
    : { engineers: engineer._id };
  const farms = await Farm.find(farmFilter).populate('owner', 'name').lean();
  const farmIds = farms.map((f) => f._id);
  const { from, to } = req.query;
  const [visits, pesticides, expenses, activity] = await Promise.all([
    Visit.find({ farm: { $in: farmIds }, engineer: engineer._id, ...dateRange('date', from, to) }).sort({ date: -1 }).populate('farm', 'name').lean(),
    Pesticide.find({ farm: { $in: farmIds }, engineer: engineer._id, ...dateRange('applicationDate', from, to) }).sort({ applicationDate: -1 }).populate('farm', 'name').lean(),
    Expense.find({ farm: { $in: farmIds }, createdBy: engineer._id, ...dateRange('date', from, to) }).sort({ date: -1 }).populate('farm', 'name').lean(),
    Activity.find({ actor: engineer._id }).sort({ at: -1 }).limit(150).lean()
  ]);
  res.json({
    engineer: publicUser(engineer),
    range: { from: from || null, to: to || null },
    farms: farms.map((f) => ({ id: String(f._id), name: f.name, governorate: f.governorate, areaFeddan: f.areaFeddan })),
    visits, pesticides, expenses, activity,
    totals: {
      farms: farms.length,
      visits: visits.length,
      hours: Math.round(visits.reduce((a, v) => a + (Number(v.durationHours) || 0), 0) * 10) / 10,
      pesticides: pesticides.length,
      pesticideCost: pesticides.reduce((a, p) => a + (Number(p.cost) || 0), 0),
      expensesLogged: expenses.length,
      expenseTotal: expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0),
      actions: activity.length
    }
  });
}));

app.get('/api/dashboard', authRequired, wrap(async (req, res) => {
  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const filter = req.user.role === 'owner' ? { owner: req.user._id } : { engineers: req.user._id };
  const farms = await Farm.find(filter).populate('engineers', 'name').sort({ createdAt: 1 }).lean();
  const ids = farms.map((f) => f._id);
  const [exp, rev, pestAll, lowStock, visits30, activity] = await Promise.all([
    Expense.aggregate([{ $match: { farm: { $in: ids }, date: { $gte: yearStart } } }, { $group: { _id: '$farm', total: { $sum: '$amount' } } }]),
    Revenue.aggregate([{ $match: { farm: { $in: ids }, date: { $gte: yearStart } } }, { $group: { _id: '$farm', total: { $sum: '$amount' } } }]),
    Pesticide.aggregate([{ $match: { farm: { $in: ids } } }, { $group: { _id: null, total: { $sum: '$cost' } } }]),
    InventoryItem.aggregate([{ $match: { farm: { $in: ids } } }, { $match: { $expr: { $lte: ['$quantity', '$minQuantity'] } } }, { $count: 'n' }]),
    Visit.countDocuments({ farm: { $in: ids }, date: { $gte: new Date(now.getTime() - 30 * 86400000) } }),
    Activity.find({ farm: { $in: ids } }).sort({ at: -1 }).limit(8).lean()
  ]);
  let moduleTotals = { inventoryValue: 0, lowStockCount: 0, unpaidTotal: 0, payrollDue: 0, purchasesTotal: 0 };
  for (const f of farms) {
    const m = await farmModules(MODELS, f._id);
    moduleTotals = {
      inventoryValue: moduleTotals.inventoryValue + m.totals.inventoryValue,
      lowStockCount: moduleTotals.lowStockCount + m.totals.lowStockCount,
      unpaidTotal: moduleTotals.unpaidTotal + m.totals.unpaidTotal,
      payrollDue: moduleTotals.payrollDue + m.totals.payrollDue,
      purchasesTotal: moduleTotals.purchasesTotal + m.totals.purchasesTotal
    };
  }
  const expMap = Object.fromEntries(exp.map((r) => [String(r._id), r.total]));
  const revMap = Object.fromEntries(rev.map((r) => [String(r._id), r.total]));
  const totalRevenue = Object.values(revMap).reduce((a, b) => a + b, 0);
  const totalExpenses = Object.values(expMap).reduce((a, b) => a + b, 0);
  const pesticideCost = (pestAll[0] || {}).total || 0;
  const totalCosts = totalExpenses + pesticideCost + moduleTotals.purchasesTotal + moduleTotals.payrollDue;
  res.json({
    role: req.user.role,
    farms: farms.map((f) => ({
      id: String(f._id), name: f.name, governorate: f.governorate, areaFeddan: f.areaFeddan,
      produce: f.produce, engineers: (f.engineers || []).map((e) => e.name),
      revenue: revMap[String(f._id)] || 0, expenses: expMap[String(f._id)] || 0
    })),
    totals: {
      farms: farms.length,
      area: farms.reduce((a, f) => a + (Number(f.areaFeddan) || 0), 0),
      revenue: totalRevenue,
      expenses: totalExpenses,
      pesticideCost,
      totalCosts,
      net: totalRevenue - totalCosts,
      lowStock: (lowStock[0] || {}).n || 0,
      visits30,
      inventoryValue: moduleTotals.inventoryValue,
      inventoryLow: moduleTotals.lowStockCount,
      invoicesUnpaid: moduleTotals.unpaidTotal,
      payrollDue: moduleTotals.payrollDue,
      purchasesTotal: moduleTotals.purchasesTotal
    },
    activity
  });
}));

app.get('/api/audit', authRequired, ownerOnly, wrap(async (req, res) => {
  const actorIds = [req.user._id, ...(await ownerEngineerIds(req.user._id))];
  const items = await Audit.find({ actor: { $in: actorIds } }).sort({ at: -1 }).limit(150).lean();
  res.json({ items });
}));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

const server = http.createServer(app);
const io = attachSocket(server, { jwtSecret: JWT_SECRET, allowedOrigins: ALLOWED_ORIGINS });
const notify = createNotifier(io);

mountModules(app, { wrap, authRequired, farmAccess, ownerOnly, logActivity, audit, notify, models: MODELS });
mountPhotos(app, { wrap, authRequired, farmAccess, logActivity, models: MODELS });
mountChat(app, { wrap, authRequired }, io, notify);

app.use('/api', (req, res) => res.status(404).json({ error: 'المسار غير موجود' }));

const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  console.error('[error]', err && err.message);
  if (err && err.name === 'ValidationError') return res.status(400).json({ error: 'بيانات غير صحيحة' });
  if (err && err.name === 'CastError') return res.status(400).json({ error: 'قيمة غير صحيحة' });
  if (err && err.code === 11000) return res.status(409).json({ error: 'هذا السجل موجود بالفعل' });
  if (err && (err.type === 'entity.too.large' || err.status === 413)) return res.status(413).json({ error: 'حجم الطلب أكبر من المسموح' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'صيغة الطلب غير صحيحة' });
  res.status(500).json({ error: 'خطأ في السيرفر' });
});

async function migrateDemoEmails() {
  const map = [
    ['owner@feky.app', 'owner@agricore.app'],
    ['mahmoud@feky.app', 'mahmoud@agricore.app'],
    ['sara@feky.app', 'sara@agricore.app']
  ];
  for (const [from, to] of map) {
    const exists = await User.findOne({ email: to });
    if (exists) continue;
    const r = await User.updateOne({ email: from }, { $set: { email: to } });
    if (r.modifiedCount) console.log('[migrate] ' + from + ' -> ' + to);
  }
}

async function renameDemoOwner() {
  const from = 'أسامة عاطف';
  const to = 'أحمد فتحي';
  const u = await User.updateOne({ name: from }, { $set: { name: to } });
  const a = await Activity.updateMany({ actorName: from }, { $set: { actorName: to } });
  const au = await Audit.updateMany({ actorName: from }, { $set: { actorName: to } });
  const ph = await Photo.updateMany({ uploaderName: from }, { $set: { uploaderName: to } });
  const ms = await Message.updateMany({ fromName: from }, { $set: { fromName: to } });
  if (u.modifiedCount || a.modifiedCount || au.modifiedCount || ph.modifiedCount || ms.modifiedCount) {
    console.log('[migrate] owner renamed:', u.modifiedCount, 'user,', a.modifiedCount, 'activity,', au.modifiedCount, 'audit,', ph.modifiedCount, 'photos,', ms.modifiedCount, 'messages');
  }
}

async function main() {
  await connectDb();
  await migrateDemoEmails();
  await renameDemoOwner();
  const count = await User.countDocuments();
  if (count === 0 && process.env.SEED_DEMO !== 'false') {
    console.log('[seed] empty database, seeding demo data');
    await seed();
  } else if (count === 0) {
    console.log('[seed] empty database, demo seeding disabled (SEED_DEMO=false)');
  }
  server.listen(PORT, () => console.log('[web] listening on ' + PORT));
}

main().catch((e) => { console.error(e); process.exit(1); });
