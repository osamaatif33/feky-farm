import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { connectSocket } from '../socket.js';
import { AuthImage, compressImage } from '../components/photos.jsx';
import { ErrorBox, Icon, Spinner } from '../components/ui.jsx';
import { useI18n } from '../i18n.jsx';

const fmtTime = (iso, lang) => new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
const fmtDay = (iso, lang) => new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function Avatar({ user, size = 38 }) {
  if (user && user.avatarUrl) return <AuthImage url={user.avatarUrl} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }} />;
  return <div className="avatar" style={{ width: size, height: size, fontSize: size / 2.6 }}>{(user && user.name ? user.name : '?').slice(0, 1)}</div>;
}

export default function Chat() {
  const { peerId } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [contacts, setContacts] = useState(null);
  const [err, setErr] = useState('');
  const [messages, setMessages] = useState([]);
  const [peer, setPeer] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [photoErr, setPhotoErr] = useState('');
  const [view, setView] = useState(null);
  const listRef = useRef(null);
  const fileRef = useRef(null);

  async function loadContacts() {
    try {
      const d = await api('/chat/contacts');
      setContacts(d.contacts || []);
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(() => { loadContacts(); }, []);

  useEffect(() => {
    if (!peerId) { setMessages([]); setPeer(null); return; }
    let alive = true;
    setErr('');
    api('/chat/' + peerId + '/messages')
      .then(async (d) => {
        if (!alive) return;
        setMessages(d.messages || []);
        setPeer(d.peer || null);
        await api('/chat/' + peerId + '/read', { method: 'POST', body: {} });
        loadContacts();
      })
      .catch((e) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [peerId]);

  useEffect(() => {
    const s = connectSocket();
    if (!s || !peerId) return;
    const onMsg = (m) => {
      if (String(m.from) !== String(peerId) && String(m.to) !== String(peerId)) return;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      if (String(m.from) === String(peerId)) api('/chat/' + peerId + '/read', { method: 'POST', body: {} }).catch(() => {});
    };
    const onRead = () => setMessages((prev) => prev.map((m) => (String(m.to) === String(peerId) ? { ...m, read: true } : m)));
    s.on('message:new', onMsg);
    s.on('message:read', onRead);
    return () => {
      s.off('message:new', onMsg);
      s.off('message:read', onRead);
    };
  }, [peerId]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length, peerId]);

  async function onPick(e) {
    const f = e.target.files && e.target.files[0];
    if (e.target) e.target.value = '';
    if (!f) return;
    setPhotoErr('');
    const out = await compressImage(f);
    if (out.error) { setPhotoErr(out.error); return; }
    setPhoto(out.data);
  }

  async function send(e) {
    if (e) e.preventDefault();
    if (!peerId) return;
    if (!text.trim() && !photo) return;
    setBusy(true);
    setErr('');
    try {
      const d = await api('/chat/' + peerId + '/messages', { method: 'POST', body: { text: text.trim(), data: photo || undefined } });
      setMessages((prev) => (prev.some((x) => x.id === d.message.id) ? prev : [...prev, d.message]));
      setText('');
      setPhoto(null);
      loadContacts();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  const grouped = useMemo(() => {
    const out = [];
    let day = '';
    for (const m of messages) {
      const d = fmtDay(m.at, lang);
      if (d !== day) { out.push({ type: 'day', key: 'd-' + m.id, label: d }); day = d; }
      out.push({ type: 'msg', key: m.id, m });
    }
    return out;
  }, [messages, lang]);

  if (err && !contacts) return <ErrorBox text={err} />;
  if (!contacts) return <Spinner />;

  const active = contacts.find((c) => String(c.user.id) === String(peerId));
  const shownPeer = peer || (active ? active.user : null);

  return (
    <div className="chatpage">
      <aside className={'chatlist' + (peerId ? ' hideSm' : '')}>
        <div className="chatlisthead">
          <b>{t('المحادثات')}</b>
          <span className="soft">{contacts.length}</span>
        </div>
        {contacts.length === 0 && (
          <div className="bellempty">
            {t(user?.role === 'owner' ? 'لسه مفيش مهندسين مسندين لمزارعك' : 'لسه مش مسند لمزرعة، أول ما صاحب المزرعة يسندك هتظهر هنا')}
          </div>
        )}
        {contacts.map((c) => (
          <button key={c.user.id} className={'chatcontact' + (String(c.user.id) === String(peerId) ? ' on' : '')} onClick={() => nav('/chat/' + c.user.id)}>
            <Avatar user={c.user} />
            <span className="chatmeta">
              <span className="chatname">{c.user.name}</span>
              <span className="chatlast">
                {c.last ? (c.last.mine ? t('أنت: ') + ' ' : '') + (c.last.text || t('صورة')) : (c.farms || []).join(', ') || t('ابدأ المحادثة')}
              </span>
            </span>
            {c.unread > 0 && <span className="badge">{c.unread}</span>}
          </button>
        ))}
      </aside>

      <section className={'chatthread' + (peerId ? '' : ' hideSm')}>
        {!peerId && <div className="chatempty">{t('اختر محادثة من القائمة')}</div>}
        {peerId && (
          <>
            <header className="chathead">
              <button className="iconbtn backbtn" onClick={() => nav('/chat')} title={t('رجوع')}><Icon name="back" size={16} /></button>
              <Avatar user={shownPeer} size={34} />
              <div className="chatheadmeta">
                <b>{shownPeer ? shownPeer.name : t('محادثة')}</b>
                <small>{active && active.farms && active.farms.length ? active.farms.join(', ') : (shownPeer && shownPeer.title) || ''}</small>
              </div>
            </header>

            <div className="chatmsgs" ref={listRef}>
              {grouped.length === 0 && <div className="chatempty">{t('مفيش رسائل بعد — ابدأ الكلام')}</div>}
              {grouped.map((row) => row.type === 'day'
                ? <div className="chatday" key={row.key}>{row.label}</div>
                : (
                  <div key={row.key} className={'msg ' + (String(row.m.from) === String(user.id) ? 'mine' : 'theirs')}>
                    {row.m.hasPhoto && (
                      <button className="msgphoto" onClick={() => setView(row.m.photoUrl)} type="button">
                        <AuthImage url={row.m.photoUrl} style={{ width: 220, height: 165, objectFit: 'cover', borderRadius: 10, display: 'block' }} />
                      </button>
                    )}
                    {row.m.text && <div className="msgtext">{row.m.text}</div>}
                    <div className="msgfoot">
                      <span>{fmtTime(row.m.at, lang)}</span>
                      {String(row.m.from) === String(user.id) && <span>{row.m.read ? t('✓✓ تم القراءة') : t('✓ تم الإرسال')}</span>}
                    </div>
                  </div>
                ))}
            </div>

            {err && <div className="err" style={{ margin: '0 12px 8px' }}>{err}</div>}
            {photoErr && <div className="err" style={{ margin: '0 12px 8px' }}>{photoErr}</div>}
            {photo && (
              <div className="chatattach">
                <AuthImage url={photo} style={{ width: 54, height: 54, objectFit: 'cover', borderRadius: 8 }} />
                <span>{t('صورة جاهزة للإرسال')}</span>
                <button className="btn btn-sm" onClick={() => setPhoto(null)} type="button">{t('إزالة')}</button>
              </div>
            )}
            <form className="chatinput" onSubmit={send}>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onPick} />
              <button className="iconbtn" type="button" title={t('إرفاق صورة')} onClick={() => fileRef.current && fileRef.current.click()}>
                <Icon name="plus" size={16} />
              </button>
              <input className="chattext" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('اكتب رسالة…')} maxLength={2000} />
              <button className="btn btn-main" type="submit" disabled={busy || (!text.trim() && !photo)}>{busy ? '…' : t('إرسال')}</button>
            </form>
          </>
        )}
      </section>

      {view && (
        <div className="lightbox" onClick={() => setView(null)}>
          <button className="lbclose" onClick={() => setView(null)}><Icon name="close" size={18} /></button>
          <AuthImage url={view} style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: 12, objectFit: 'contain' }} />
        </div>
      )}
    </div>
  );
}
