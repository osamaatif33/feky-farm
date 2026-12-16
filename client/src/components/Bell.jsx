import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { connectSocket } from '../socket.js';
import { useI18n } from '../i18n.jsx';

const TYPE_KEY = {
  message: 'رسالة',
  report: 'تقرير',
  assignment: 'إسناد'
};

function timeAgo(iso, t, lang) {
  const d = new Date(iso);
  const diff = Math.max(0, Date.now() - d.getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return t('الآن');
  if (m < 60) return t('منذ {n} دقيقة', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('منذ {n} ساعة', { n: h });
  const days = Math.floor(h / 24);
  if (days < 30) return t('منذ {n} يوم', { n: days });
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB');
}

export function Bell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const nav = useNavigate();
  const { t, lang } = useI18n();

  async function load() {
    try {
      const d = await api('/notifications');
      setItems(d.items || []);
      setUnread(d.unread || 0);
    } catch (e) {
      /* ignore */
    }
  }

  useEffect(() => {
    load();
    const s = connectSocket();
    if (!s) return;
    const onNew = (n) => {
      setItems((prev) => [n, ...prev].slice(0, 60));
      setUnread((u) => u + 1);
    };
    s.on('notification:new', onNew);
    return () => s.off('notification:new', onNew);
  }, []);

  useEffect(() => {
    function onDoc(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      try {
        await api('/notifications/read', { method: 'POST', body: { all: true } });
        setUnread(0);
        setItems((prev) => prev.map((x) => ({ ...x, read: true })));
      } catch (e) {
        /* ignore */
      }
    }
  }

  function go(n) {
    setOpen(false);
    if (n.link) nav(n.link);
  }

  return (
    <div className="bellwrap" ref={boxRef}>
      <button className="iconbtn bell" title={t('الإشعارات')} onClick={toggle} aria-label={t('الإشعارات')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="bellpanel">
          <div className="bellhead">
            <b>{t('الإشعارات')}</b>
            <span className="soft">{unread > 0 ? unread + ' ' + t('غير مقروء') : t('لا جديد')}</span>
          </div>
          <div className="belllist">
            {items.length === 0 && <div className="bellempty">{t('مفيش إشعارات لحد الآن')}</div>}
            {items.map((n) => (
              <button key={n.id} className={'bellitem' + (n.read ? '' : ' unread')} onClick={() => go(n)}>
                <span className="belltype">{t(TYPE_KEY[n.type] || 'تنبيه')}</span>
                <span className="belltitle">{n.title}</span>
                {n.body && <span className="bellbody">{n.body}</span>}
                <span className="belltime">{timeAgo(n.at, t, lang)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function useChatUnread() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const d = await api('/chat/unread');
        if (alive) setUnread(d.unread || 0);
      } catch (e) {
        /* ignore */
      }
    };
    load();
    const s = connectSocket();
    if (!s) return () => { alive = false; };
    const onMsg = () => load();
    const onRead = () => load();
    s.on('message:new', onMsg);
    s.on('message:read', onRead);
    return () => {
      alive = false;
      s.off('message:new', onMsg);
      s.off('message:read', onRead);
    };
  }, []);
  return unread;
}
