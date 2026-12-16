import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Icon, Logo } from './ui.jsx';
import { AuthImage } from './photos.jsx';
import { Bell, useChatUnread } from './Bell.jsx';

export function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const chatUnread = useChatUnread();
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
            <small>إدارة المزارع والتقارير</small>
          </div>
          <span className="rolechip">{user?.role === 'owner' ? 'صاحب مزرعة' : 'مهندس زراعي'}</span>
          <Bell />
          {user?.avatarUrl && <AuthImage url={user.avatarUrl} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />}
          <button className="iconbtn" title="خروج" onClick={() => { logout(); nav('/login'); }}>
            <Icon name="logout" size={16} />
          </button>
        </header>

        <nav className="topnav">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'on' : '')}>
              {it.label}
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
            <span>{it.label}</span>
            {it.badge > 0 && <span className="navbadge">{it.badge}</span>}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
