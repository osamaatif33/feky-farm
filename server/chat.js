import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { User, Farm, Message, Notification } from './models.js';

const MAX_TEXT = 2000;
const MAX_PHOTO = 1.6 * 1024 * 1024;

export const conversationKey = (a, b) => [String(a), String(b)].sort().join('_');

const publicUser = (u) => u ? {
  id: String(u._id), name: u.name, role: u.role, title: u.title || '',
  avatarUrl: u.avatar && u.avatar.data
    ? '/api/users/' + String(u._id) + '/avatar?v=' + new Date(u.avatar.updatedAt || u.updatedAt || Date.now()).getTime()
    : null
} : null;

const serializeNotification = (n) => ({
  id: String(n._id),
  type: n.type,
  title: n.title || '',
  body: n.body || '',
  link: n.link || '',
  farm: n.farm ? String(n.farm) : null,
  actorName: n.actorName || '',
  read: !!n.readAt,
  at: n.createdAt
});

const serializeMessage = (m) => ({
  id: String(m._id),
  from: String(m.from),
  to: String(m.to),
  fromName: m.fromName || '',
  fromRole: m.fromRole || '',
  text: m.text || '',
  hasPhoto: !!(m.photo && m.photo.data && m.photo.data.length),
  photoUrl: m.photo && m.photo.data && m.photo.data.length ? '/api/messages/' + String(m._id) + '/photo' : null,
  read: !!m.readAt,
  at: m.createdAt
});

export function createNotifier(io) {
  return async function notify(input) {
    try {
      const n = await Notification.create({
        user: input.userId,
        type: input.type,
        title: String(input.title || '').slice(0, 160),
        body: String(input.body || '').slice(0, 400),
        link: String(input.link || '').slice(0, 200),
        refId: input.refId ? String(input.refId) : '',
        farm: input.farm || undefined,
        actorName: String(input.actorName || '').slice(0, 120)
      });
      if (io) io.to('u:' + String(input.userId)).emit('notification:new', serializeNotification(n));
      return n;
    } catch (e) {
      console.error('[notify]', e.message);
      return null;
    }
  };
}

export function attachSocket(server, { jwtSecret, allowedOrigins }) {
  const io = new Server(server, {
    serveClient: false,
    cors: {
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if ((allowedOrigins || []).includes(origin)) return cb(null, true);
        return cb(null, false);
      }
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth && socket.handshake.auth.token) || '';
      const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      if (payload.typ !== 'access') return next(new Error('unauthorized'));
      const user = await User.findById(payload.sub).select('_id active tokenVersion');
      if (!user || user.active === false) return next(new Error('unauthorized'));
      if ((user.tokenVersion || 0) !== (payload.tv || 0)) return next(new Error('unauthorized'));
      socket.data.userId = String(user._id);
      next();
    } catch (e) {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('u:' + socket.data.userId);
    socket.emit('ready', { userId: socket.data.userId });
  });

  return io;
}

export function mountChat(app, ctx, io, notify) {
  const { wrap, authRequired } = ctx;

  async function canChat(a, b) {
    if (!mongoose.isValidObjectId(b)) return false;
    const ua = await User.findById(a).select('role').lean();
    const ub = await User.findById(b).select('role').lean();
    if (!ua || !ub) return false;
    if (ua.role === ub.role) return false;
    const ownerId = ua.role === 'owner' ? a : b;
    const engineerId = ua.role === 'owner' ? b : a;
    const farm = await Farm.findOne({ owner: ownerId, engineers: engineerId }).select('_id name').lean();
    return farm || null;
  }

  app.get('/api/chat/contacts', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const peers = new Map();
    if (req.user.role === 'owner') {
      const farms = await Farm.find({ owner: me }).select('name engineers').populate('engineers', 'name role title avatar');
      for (const f of farms) {
        for (const e of f.engineers || []) {
          const key = String(e._id);
          if (!peers.has(key)) peers.set(key, { user: e, farms: [] });
          peers.get(key).farms.push(f.name);
        }
      }
    } else {
      const farms = await Farm.find({ engineers: me }).select('name owner').populate('owner', 'name role title avatar');
      for (const f of farms) {
        if (!f.owner) continue;
        const key = String(f.owner._id);
        if (!peers.has(key)) peers.set(key, { user: f.owner, farms: [] });
        peers.get(key).farms.push(f.name);
      }
    }

    const list = [];
    for (const [peerId, info] of peers) {
      const conv = conversationKey(me, peerId);
      const unread = await Message.countDocuments({ conversation: conv, from: peerId, to: me, readAt: null });
      const last = await Message.findOne({ conversation: conv }).sort({ createdAt: -1 }).select('text photo createdAt from').lean();
      list.push({
        user: publicUser(info.user),
        farms: info.farms,
        unread,
        last: last ? { text: last.text || '', hasPhoto: !!(last.photo && last.photo.data), at: last.createdAt, mine: String(last.from) === me } : null
      });
    }
    list.sort((a, b) => {
      const ta = a.last ? new Date(a.last.at).getTime() : 0;
      const tb = b.last ? new Date(b.last.at).getTime() : 0;
      return tb - ta;
    });
    res.json({ contacts: list });
  }));

  app.get('/api/chat/:peerId/messages', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const peer = String(req.params.peerId);
    const rel = await canChat(me, peer);
    if (!rel) return res.status(403).json({ error: 'لا يمكنك محادثة هذا المستخدم' });
    const conv = conversationKey(me, peer);
    const q = { conversation: conv };
    if (req.query.before && mongoose.isValidObjectId(req.query.before)) {
      const cur = await Message.findById(req.query.before).select('createdAt').lean();
      if (cur) q.createdAt = { $lt: cur.createdAt };
    }
    const items = await Message.find(q).sort({ createdAt: -1 }).limit(60).lean();
    items.reverse();
    res.json({
      messages: items.map(serializeMessage),
      peer: publicUser(await User.findById(peer)),
      unread: await Message.countDocuments({ conversation: conv, from: peer, to: me, readAt: null })
    });
  }));

  app.post('/api/chat/:peerId/messages', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const peer = String(req.params.peerId);
    const rel = await canChat(me, peer);
    if (!rel) return res.status(403).json({ error: 'لا يمكنك محادثة هذا المستخدم' });
    const text = String(req.body.text || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').trim().slice(0, MAX_TEXT);
    let photo;
    if (req.body.data) {
      const parsed = parseDataUrl(req.body.data);
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      photo = parsed.photo;
    }
    if (!text && !photo) return res.status(400).json({ error: 'اكتب رسالة أو أضف صورة' });

    const doc = await Message.create({
      conversation: conversationKey(me, peer),
      from: req.user._id,
      to: peer,
      fromName: req.user.name,
      fromRole: req.user.role,
      text,
      photo
    });
    const payload = serializeMessage(doc);
    if (io) {
      io.to('u:' + peer).emit('message:new', payload);
      io.to('u:' + me).emit('message:new', payload);
    }
    await notify({
      userId: peer,
      type: 'message',
      title: 'رسالة جديدة من ' + req.user.name,
      body: text ? text.slice(0, 120) : 'صورة',
      link: '/chat/' + me,
      refId: String(doc._id),
      actorName: req.user.name
    });
    res.status(201).json({ message: payload });
  }));

  app.post('/api/chat/:peerId/read', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const peer = String(req.params.peerId);
    const conv = conversationKey(me, peer);
    const r = await Message.updateMany(
      { conversation: conv, from: peer, to: me, readAt: null },
      { $set: { readAt: new Date() } }
    );
    if (r.modifiedCount && io) io.to('u:' + peer).emit('message:read', { conversation: conv, by: me });
    res.json({ ok: true, marked: r.modifiedCount });
  }));

  app.get('/api/messages/:id/photo', authRequired, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'معرّف غير صحيح' });
    const m = await Message.findById(req.params.id);
    if (!m || !m.photo || !m.photo.data) return res.status(404).json({ error: 'الصورة غير موجودة' });
    const me = String(req.user._id);
    if (String(m.from) !== me && String(m.to) !== me) return res.status(403).json({ error: 'لا تملك صلاحية على هذه الصورة' });
    res.setHeader('Content-Type', m.photo.mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(m.photo.data);
  }));

  app.get('/api/notifications', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const items = await Notification.find({ user: me }).sort({ createdAt: -1 }).limit(60).lean();
    const unread = await Notification.countDocuments({ user: me, readAt: null });
    res.json({ items: items.map(serializeNotification), unread });
  }));

  app.get('/api/notifications/count', authRequired, wrap(async (req, res) => {
    const unread = await Notification.countDocuments({ user: String(req.user._id), readAt: null });
    res.json({ unread });
  }));

  app.post('/api/notifications/read', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const q = { user: me, readAt: null };
    const ids = Array.isArray(req.body.ids) ? req.body.ids.filter((x) => mongoose.isValidObjectId(x)) : [];
    if (ids.length) q._id = { $in: ids };
    const r = await Notification.updateMany(q, { $set: { readAt: new Date() } });
    res.json({ ok: true, marked: r.modifiedCount });
  }));

  app.get('/api/chat/unread', authRequired, wrap(async (req, res) => {
    const me = String(req.user._id);
    const unread = await Message.countDocuments({ to: me, readAt: null });
    res.json({ unread });
  }));
}

function parseDataUrl(dataUrl) {
  const s = String(dataUrl || '');
  const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if (!m) return { error: 'الملف ليس صورة صحيحة (JPEG أو PNG أو WebP)' };
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) return { error: 'الصورة فارغة' };
  if (buf.length > MAX_PHOTO) return { error: 'حجم الصورة أكبر من الحد (١.٦ ميجا بعد التصغير)' };
  const mime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  const magicOk = (mime === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8)
    || (mime === 'image/png' && buf[0] === 0x89 && buf[1] === 0x50)
    || (mime === 'image/webp' && buf.slice(8, 12).toString() === 'WEBP');
  if (!magicOk) return { error: 'الملف ليس صورة صحيحة (JPEG أو PNG أو WebP)' };
  return { photo: { data: buf, mime, size: buf.length } };
}
