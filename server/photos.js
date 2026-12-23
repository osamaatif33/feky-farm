import mongoose from 'mongoose';

const MAX_BYTES = 1.6 * 1024 * 1024;
const MAX_ITEMS = 10;
const clean = (v, max = 300) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);

export function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) return { error: 'الملف ليس صورة صحيحة (JPEG أو PNG أو WebP)' };
  const mime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
  if (!buf.length) return { error: 'الصورة فاضية' };
  const magic = buf.subarray(0, 12);
  const isJpeg = magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff;
  const isPng = magic[0] === 0x89 && magic[1] === 0x50 && magic[2] === 0x4e && magic[3] === 0x47;
  const isWebp = magic.subarray(0, 4).toString('ascii') === 'RIFF' && magic.subarray(8, 12).toString('ascii') === 'WEBP';
  const ok = (mime === 'image/jpeg' && isJpeg) || (mime === 'image/png' && isPng) || (mime === 'image/webp' && isWebp);
  if (!ok) return { error: 'محتوى الملف مش مطابق لنوع الصورة' };
  if (buf.length > MAX_BYTES) return { error: 'حجم الصورة أكبر من الحد (١.٦ ميجا بعد التصغير)' };
  return { mime, buf, size: buf.length };
}

export function mountPhotos(app, ctx) {
  const { wrap, authRequired, farmAccess, models } = ctx;
  const { Farm, Photo, User } = models;

  async function canSeeFarm(user, farmId) {
    const farm = await Farm.findById(farmId);
    if (!farm) return null;
    const isOwner = String(farm.owner) === String(user._id);
    const isEngineer = farm.engineers.some((e) => String(e) === String(user._id));
    return isOwner || isEngineer ? farm : null;
  }

  const toMeta = (p) => ({
    id: String(p._id),
    title: p.title,
    description: p.description,
    date: p.date,
    kind: p.kind,
    refId: p.refId ? String(p.refId) : null,
    uploaderName: p.uploaderName,
    uploaderRole: p.uploaderRole,
    width: p.width,
    height: p.height,
    size: p.size,
    url: '/api/photos/' + String(p._id) + '/data'
  });

  app.get('/api/farms/:farmId/photos', authRequired, farmAccess, wrap(async (req, res) => {
    const q = { farm: req.farm._id };
    if (['gallery', 'movement', 'visit', 'expense', 'invoice', 'purchase'].includes(req.query.kind)) q.kind = req.query.kind;
    const items = await Photo.find(q).select('-data').sort({ date: -1, createdAt: -1 }).limit(300).lean();
    res.json({ items: items.map(toMeta), maxBytes: MAX_BYTES });
  }));

  app.post('/api/farms/:farmId/photos', authRequired, farmAccess, wrap(async (req, res) => {
    const list = Array.isArray(req.body.items) ? req.body.items.slice(0, MAX_ITEMS) : [];
    if (!list.length) return res.status(400).json({ error: 'اختر صورة واحدة على الأقل' });
    const kind = ['gallery', 'movement', 'visit', 'expense', 'invoice', 'purchase'].includes(req.body.kind) ? req.body.kind : 'gallery';
    const created = [];
    for (const raw of list) {
      const parsed = parseDataUrl(raw.data);
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      const doc = await Photo.create({
        farm: req.farm._id,
        uploader: req.user._id,
        uploaderName: req.user.name,
        uploaderRole: req.user.role,
        title: clean(raw.title, 120),
        description: clean(raw.description, 400),
        date: raw.date && !Number.isNaN(new Date(raw.date).getTime()) ? new Date(raw.date) : new Date(),
        kind,
        refId: mongoose.isValidObjectId(raw.refId) ? raw.refId : undefined,
        mime: parsed.mime,
        size: parsed.size,
        width: Number(raw.width) || 0,
        height: Number(raw.height) || 0,
        data: parsed.buf
      });
      created.push(doc);
    }
    await ctx.logActivity(req, req.farm._id, 'create', 'photo', 'رفع ' + created.length + ' صورة');
    res.status(201).json({ items: created.map(toMeta) });
  }));

  app.get('/api/photos/:id/data', authRequired, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).end();
    const photo = await Photo.findById(req.params.id);
    if (!photo) return res.status(404).end();
    const farm = await canSeeFarm(req.user, photo.farm);
    if (!farm) return res.status(403).json({ error: 'لا تملك صلاحية على هذه الصورة' });
    res.setHeader('Content-Type', photo.mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(photo.data);
  }));

  app.delete('/api/photos/:id', authRequired, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'معرّف غير صحيح' });
    const photo = await Photo.findById(req.params.id);
    if (!photo) return res.status(404).json({ error: 'الصورة غير موجودة' });
    const farm = await canSeeFarm(req.user, photo.farm);
    if (!farm) return res.status(403).json({ error: 'لا تملك صلاحية على هذه الصورة' });
    const isOwner = String(farm.owner) === String(req.user._id);
    const isUploader = String(photo.uploader) === String(req.user._id);
    if (!isOwner && !isUploader) return res.status(403).json({ error: 'تحذف صورك فقط، أو صور مزرعتك كصاحب مزرعة' });
    await photo.deleteOne();
    res.json({ ok: true });
  }));

  app.post('/api/auth/photo', authRequired, wrap(async (req, res) => {
    const parsed = parseDataUrl(req.body.data);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    req.user.avatar = { data: parsed.buf, mime: parsed.mime, updatedAt: new Date() };
    await req.user.save();
    res.json({ ok: true, avatarUrl: '/api/users/' + String(req.user._id) + '/avatar?v=' + Date.now() });
  }));

  app.delete('/api/auth/photo', authRequired, wrap(async (req, res) => {
    req.user.avatar = undefined;
    await req.user.save();
    res.json({ ok: true });
  }));

  app.get('/api/users/:id/avatar', authRequired, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).end();
    const user = await User.findById(req.params.id).select('avatar createdBy');
    if (!user || !user.avatar || !user.avatar.data) return res.status(404).end();
    const me = String(req.user._id);
    const target = String(user._id);
    if (me !== target) {
      const related = (user.createdBy && String(user.createdBy) === me)
        || (req.user.createdBy && String(req.user.createdBy) === target)
        || await Farm.exists({ $or: [
          { owner: target, engineers: req.user._id },
          { owner: req.user._id, engineers: target },
          { engineers: { $all: [req.user._id, target] } }
        ] });
      if (!related) return res.status(403).end();
    }
    res.setHeader('Content-Type', user.avatar.mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.send(user.avatar.data);
  }));
}
