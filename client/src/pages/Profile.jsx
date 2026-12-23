import React, { useState } from 'react';
import { api, setTokens } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Icon } from '../components/ui.jsx';
import { AuthImage, compressImage } from '../components/photos.jsx';
import { useI18n } from '../i18n.jsx';

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const { t } = useI18n();
  const [avatarErr, setAvatarErr] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);

  async function onAvatar(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setAvatarBusy(true); setAvatarErr('');
    try {
      const img = await compressImage(file);
      if (img.error) { setAvatarErr(img.error); return; }
      const res = await api('/auth/photo', { method: 'POST', body: { data: img.data } });
      setUser({ ...user, avatarUrl: res.avatarUrl });
    } catch (err) {
      setAvatarErr(err.message);
    } finally {
      setAvatarBusy(false);
      if (e.target) e.target.value = '';
    }
  }
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setBusy(true); setMsg(''); setErr('');
    try {
      const r = await api('/auth/password', { method: 'POST', body: { currentPassword: cur, newPassword: next } });
      if (r && r.token) setTokens({ token: r.token, refreshToken: r.refreshToken });
      setMsg(t('تم تغيير كلمة المرور'));
      setCur(''); setNext('');
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="row">
          {user.avatarUrl
            ? <AuthImage url={user.avatarUrl} style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover' }} />
            : <div className="avatar" style={{ width: 52, height: 52, fontSize: 18 }}>{user.name.slice(0, 1)}</div>}
          <div style={{ flex: 1 }}>
            <h2>{user.name}</h2>
            <small>{user.email}</small>
          </div>
          <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
            <Icon name="plus" size={14} /> {avatarBusy ? t('جاري الرفع…') : t('صورة الحساب')}
            <input type="file" accept="image/*" onChange={onAvatar} style={{ display: 'none' }} />
          </label>
        </div>
        {avatarErr && <div className="err" style={{ marginTop: 8 }}>{avatarErr}</div>}
        <dl className="kv" style={{ marginTop: 12 }}>
          <dt>{t('الدور')}</dt><dd>{user.role === 'owner' ? 'صاحب مزرعة' : 'مهندس زراعي'}</dd>
          {user.phone && <><dt>{t('التليفون')}</dt><dd>{user.phone}</dd></>}
          {user.title && <><dt>{t('المسمى')}</dt><dd>{user.title}</dd></>}
          {user.specialty && <><dt>{t('التخصص')}</dt><dd>{user.specialty}</dd></>}
        </dl>
      </div>

      <form className="card" onSubmit={save}>
        <h2 style={{ marginBottom: 8 }}>{t('تغيير كلمة المرور')}</h2>
        {msg && <div className="chip main" style={{ marginBottom: 8 }}>{msg}</div>}
        {err && <div className="err">{err}</div>}
        <div className="field"><label>{t('كلمة المرور الحالية')}</label><input type="password" value={cur} onChange={(e) => setCur(e.target.value)} required /></div>
        <div className="field"><label>{t('كلمة المرور الجديدة')}</label><input type="password" value={next} onChange={(e) => setNext(e.target.value)} required /></div>
        {next && (() => {
          const score = Math.min(4, (next.length >= 8 ? 1 : 0) + (next.length >= 12 ? 1 : 0) + (/[A-Za-z]/.test(next) && /\d/.test(next) ? 1 : 0) + (/[^A-Za-z0-9]/.test(next) ? 1 : 0));
          const colors = ['#b4442f', '#e07b39', '#f5c827', '#a3d635', '#128a4b'];
          return <div className="pwmeter" aria-hidden="true"><span style={{ width: ((score + 1) * 20) + '%', background: colors[score] }} /></div>;
        })()}
        <button className="btn btn-main" type="submit" disabled={busy}>{busy ? t('جاري الحفظ…') : t('حفظ')}</button>
      </form>

      <button className="btn btn-danger" onClick={logout}><Icon name="logout" size={16} /> {t('خروج من الحساب')}</button>
    </div>
  );
}
