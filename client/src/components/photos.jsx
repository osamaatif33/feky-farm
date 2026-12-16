import React, { useEffect, useRef, useState } from 'react';
import { api, getToken } from '../api.js';
import { Empty, ErrorBox, Icon, Modal, Spinner } from './ui.jsx';
import { fmtDate } from '../lib.js';
import { useI18n } from '../i18n.jsx';

const KIND_LABEL = { gallery: 'معرض', movement: 'حركة مخزون', visit: 'زيارة', expense: 'مصرف', invoice: 'فاتورة', purchase: 'شراء' };
const MAX_EDGE = 1600;
const MAX_BYTES = 1.6 * 1024 * 1024;

export function compressImage(file) {
  const { t } = useI18n();
  return new Promise((resolve) => {
    if (!file || !/^image\//.test(file.type)) {
      resolve({ error: 'الملف "' + (file?.name || '') + '" ليس صورة' });
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve({ error: 'مش قادر أقرأ الملف' });
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve({ error: 'الصورة تالفة أو غير مدعومة' });
      img.onload = () => {
        const ratio = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.82;
        let data = canvas.toDataURL('image/jpeg', quality);
        while (data.length * 0.75 > MAX_BYTES && quality > 0.4) {
          quality -= 0.12;
          data = canvas.toDataURL('image/jpeg', quality);
        }
        const size = Math.round(data.length * 0.75);
        if (size > MAX_BYTES) {
          resolve({ error: 'الصورة "' + file.name + '" كبيرة جداً حتى بعد التصغير' });
          return;
        }
        resolve({ data, width: w, height: h, size, name: file.name });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function AuthImage({ url, alt = '', style, className }) {
  const { t } = useI18n();
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let revoked = null;
    let cancelled = false;
    setSrc(null); setFailed(false);
    fetch(url, { headers: { Authorization: 'Bearer ' + getToken() } })
      .then((r) => { if (!r.ok) throw new Error('fail'); return r.blob(); })
      .then((b) => { if (cancelled) return; revoked = URL.createObjectURL(b); setSrc(revoked); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; if (revoked) URL.revokeObjectURL(revoked); };
  }, [url]);
  if (failed) return <div className={className} style={{ ...style, display: 'grid', placeItems: 'center', background: 'var(--bg)', color: 'var(--soft)', fontSize: 11 }}>{t('تعذر تحميل الصورة')}</div>;
  if (!src) return <div className={className} style={{ ...style, background: 'var(--bg)' }} />;
  return <img src={src} alt={alt} className={className} style={style} />;
}

export function PhotoPicker({ files, setFiles, label = 'صور (اختياري)' }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  async function onPick(e) {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;
    setBusy(true); setErr('');
    const out = [];
    const errs = [];
    for (const f of picked.slice(0, 10)) {
      const res = await compressImage(f);
      if (res.error) errs.push(res.error); else out.push(res);
    }
    setFiles([...(files || []), ...out].slice(0, 10));
    if (errs.length) setErr(errs.join(' · '));
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div style={{ marginTop: 8 }}>
      <div className="spread">
        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--soft)' }}>{label}</label>
        <button type="button" className="btn btn-sm" onClick={() => inputRef.current && inputRef.current.click()} disabled={busy}>
          <Icon name="plus" size={14} /> {busy ? 'جاري التصغير…' : 'إضافة صور'}
        </button>
      </div>
      <input ref={inputRef} type="file" accept="image/*" multiple onChange={onPick} style={{ display: 'none' }} />
      {err && <div className="err" style={{ marginTop: 6 }}>{err}</div>}
      {(files || []).length > 0 && (
        <div className="row" style={{ marginTop: 8 }}>
          {(files || []).map((f, i) => (
            <div key={i} style={{ position: 'relative' }}>
              <img src={f.data} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />
              <button type="button" className="iconbtn" style={{ position: 'absolute', top: -6, left: -6, width: 22, height: 22, padding: 0 }}
                onClick={() => setFiles(files.filter((_, idx) => idx !== i))} title="إزالة">
                <Icon name="close" size={11} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export async function uploadPhotos(farmId, kind, files, meta = {}) {
  if (!files || !files.length) return null;
  return api('/farms/' + farmId + '/photos', {
    method: 'POST',
    body: {
      kind,
      items: files.map((f) => ({ data: f.data, width: f.width, height: f.height, title: meta.title || '', description: meta.description || '', date: meta.date, refId: meta.refId }))
    }
  });
}

export function PhotoGrid({ photos, onOpen, onDelete }) {
  const { t } = useI18n();
  if (!photos || photos.length === 0) return <Empty text="لا صور بعد" />;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
      {photos.map((p) => (
        <div key={p.id} style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden', background: 'var(--card)' }}>
          <button type="button" onClick={() => onOpen && onOpen(p)} style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'zoom-in' }}>
            <AuthImage url={p.url} style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }} />
          </button>
          <div style={{ padding: '6px 8px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700 }}>{p.title || KIND_LABEL[p.kind] || 'صورة'}</div>
            <div style={{ fontSize: 10.5, color: 'var(--soft)' }}>{fmtDate(p.date)}</div>
            <div style={{ fontSize: 10.5, color: 'var(--soft)' }}>{p.uploaderName}{p.uploaderRole === 'engineer' ? ' · مهندس' : ''}</div>
            {onDelete && (
              <button type="button" className="btn btn-sm" style={{ marginTop: 4, padding: '2px 6px', fontSize: 10.5 }} onClick={() => onDelete(p)}>{t('حذف')}</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Lightbox({ photo, onClose }) {
  const { t } = useI18n();
  return (
    <Modal open={!!photo} title={photo ? (photo.title || 'صورة') : ''} onClose={onClose}
      footer={<button className="btn" onClick={onClose}>{t('إغلاق')}</button>}>
      {photo && (
        <div>
          <AuthImage url={photo.url} style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 10, background: 'var(--bg)' }} />
          <div className="hint" style={{ marginTop: 8 }}>
            {[photo.description, fmtDate(photo.date), photo.uploaderName, KIND_LABEL[photo.kind]].filter(Boolean).join(' · ')}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function GalleryTab({ farmId, canEdit }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [files, setFiles] = useState([]);
  const [meta, setMeta] = useState({ title: '', description: '', date: new Date().toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const load = () => api('/farms/' + farmId + '/photos').then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [farmId]);

  async function save() {
    setBusy(true); setErr('');
    try {
      await uploadPhotos(farmId, 'gallery', files, meta);
      setFiles([]); setMeta({ title: '', description: '', date: new Date().toISOString().slice(0, 10) });
      setShowForm(false); load();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  async function remove(p) {
    if (!confirm('حذف الصورة؟')) return;
    try { await api('/photos/' + p.id, { method: 'DELETE' }); load(); } catch (e) { alert(e.message); }
  }

  if (!data && !err) return <Spinner />;
  if (err && !data) return <ErrorBox text={err} />;

  const photos = data.items || [];

  return (
    <div className="stack">
      <div className="spread">
        <h2>{t('معرض صور المزرعة')}</h2>
        <button className="btn btn-main" onClick={() => setShowForm(true)}><Icon name="plus" size={16} /> {t('صور جديدة')}</button>
      </div>
      <div className="card">
        <small>{photos.length} صورة · صور صاحب المزرعة والمهندسين، كل صورة بتاريخها واسم من رفعها.</small>
      </div>
      {err && <ErrorBox text={err} />}
      <div className="card">
        <PhotoGrid photos={photos} onOpen={setOpen} onDelete={remove} />
      </div>

      <Modal open={showForm} title="رفع صور" onClose={() => setShowForm(false)}
        footer={<><button className="btn btn-main" onClick={save} disabled={busy || files.length === 0}>{busy ? 'جاري الرفع…' : 'رفع'}</button><button className="btn" onClick={() => setShowForm(false)}>{t('إلغاء')}</button></>}>
        <div className="formgrid">
          <div className="field"><label>{t('عنوان الصورة')}</label><input value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} placeholder="مثال: حالة القمح بعد الرش" /></div>
          <div className="field"><label>{t('التاريخ')}</label><input type="date" value={meta.date} onChange={(e) => setMeta({ ...meta, date: e.target.value })} /></div>
        </div>
        <div className="field"><label>{t('وصف قصير')}</label><textarea value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
        <PhotoPicker files={files} setFiles={setFiles} label="الصور (حتى ١٠ صور، تُصغَّر في المتصفح قبل الرفع)" />
      </Modal>

      <Lightbox photo={open} onClose={() => setOpen(null)} />
    </div>
  );
}
