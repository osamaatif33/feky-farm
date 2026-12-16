import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Icon, Logo } from './ui.jsx';
import { AuthImage } from './photos.jsx';
import { Bell, useChatUnread } from './Bell.jsx';
import { useI18n } from '../i18n.jsx';

export function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const chatUnread = useChatUnread();
  const { t, theme, setTheme, lang, setLang } = useI18n();
  const items = user?.role === 'owner'
    ? [
        { to: '/', label: 'الرئيسية', icon: 'home', end: true },
        { to: '/farms', label: 'المزارع', icon: 'leaf' },
        { to: '/reports', label: 'التقارير', icon: 'chart' },
        { to: '/chat', label: 'المحادثات', icon: 'chat', badge: chatUnread },
        { to: '/team', label: 'الفريق', icon: 'users' },
        { to: '/profile', label: 'حسابي', icon: 'user' }
      ]
    : [
        { to: '/', label: 'الرئيسية', icon: 'home', end: true },
        { to: '/farms', label: 'المزارع', icon: 'leaf' },
        { to: '/reports', label: 'التقارير', icon: 'chart' },
        { to: '/chat', label: 'المحادثات', icon: 'chat', badge: chatUnread },
        { to: '/engineer', label: 'شغلي', icon: 'spark' },
        { to: '/profile', label: 'حسابي', icon: 'user' }
      ];

  return (
    <>
      <div className="wrap">
        <header className="topbar">
          <div className="logo"><Logo size={42} /></div>
          <div className="titles">
            <h1>AgriCore</h1>
            <small>{t('إدارة المزارع والتقارير')}</small>
          </div>
          <span className="rolechip">{t(user?.role === 'owner' ? 'صاحب مزرعة' : 'مهندس زراعي')}</span>
          <button className="iconbtn" title={t('المظهر')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19" /></svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></svg>
            )}
          </button>
          <button className="iconbtn langbtn" title={t('اللغة')} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
            {lang === 'ar' ? 'EN' : 'ع'}
          </button>
          <Bell />
          {user?.avatarUrl && <AuthImage url={user.avatarUrl} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />}
          <button className="iconbtn" title={t('خروج')} onClick={() => { logout(); nav('/login'); }}>
            <Icon name="logout" size={16} />
          </button>
        </header>

        <nav className="topnav">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'on' : '')}>
              {t(it.label)}
              {it.badge > 0 && <span className="navbadge">{it.badge}</span>}
            </NavLink>
          ))}
        </nav>

        <main style={{ paddingBottom: 20 }}>
          <Outlet />
        </main>
      </div>

      <nav className="bottomnav">
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'on' : '')}>
            <Icon name={it.icon} />
            <span>{t(it.label)}</span>
            {it.badge > 0 && <span className="navbadge">{it.badge}</span>}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
