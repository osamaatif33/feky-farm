import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Icon, Logo } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const { t } = useI18n();
  const nav = useNavigate();
  const [email, setEmail] = useState('owner@agricore.app');
  const [password, setPassword] = useState('demo1234');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const user = await login(email.trim(), password);
      nav(user.role === 'owner' ? '/' : '/engineer');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  function fill(kind) {
    if (kind === 'owner') { setEmail('owner@agricore.app'); setPassword('demo1234'); }
    if (kind === 'engineer') { setEmail('mahmoud@agricore.app'); setPassword('demo1234'); }
    if (kind === 'engineer2') { setEmail('sara@agricore.app'); setPassword('demo1234'); }
  }

  return (
    <div className="login">
     <div className="shell">
      <section className="hero">
        <div>
          <h2>{t('مزرعتك كلها، في مكان واحد')}</h2>
          <p>{t('نظام إدارة المزارع: المبيدات، المخزن، المصاريف، الزيارات والتقارير')}</p>
          <div className="feats">
            <span>{t('المبيدات')}</span><span>{t('المخزن')}</span><span>{t('المصاريف')}</span>
            <span>{t('الزيارات')}</span><span>{t('التقارير')}</span>
          </div>
        </div>
      </section>
      <section className="panel">
      <div className="box">
        <div className="brand">
          <div className="logo"><Logo size={62} /></div>
          <h1>AgriCore</h1>
          <small>{t('نظام إدارة المزارع: المبيدات، المخزن، المصاريف، الزيارات والتقارير')}</small>
        </div>

        <form className="card" onSubmit={submit}>
          <ErrorBox text={err} />
          <div className="field">
            <label htmlFor="email">{t('البريد الإلكتروني')}</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </div>
          <div className="field">
            <label htmlFor="password">{t('كلمة المرور')}</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <button className="btn btn-main btn-block" type="submit" disabled={busy}>
            <Icon name="user" size={16} /> {busy ? t('جاري الدخول…') : t('تسجيل الدخول')}
          </button>
        </form>

        <div className="demo" style={{ marginTop: 12 }}>
          <div style={{ marginBottom: 6 }}><b>{t('حسابات تجريبية')}</b> {t('— اضغط للاختيار')}</div>
          <div className="cred" onClick={() => fill('owner')} style={{ cursor: 'pointer' }}>
            <span>{t('صاحب المزرعة')}</span><span>owner@agricore.app / demo1234</span>
          </div>
          <div className="cred" onClick={() => fill('engineer')} style={{ cursor: 'pointer' }}>
            <span>{t('مهندس: محمود')}</span><span>mahmoud@agricore.app / demo1234</span>
          </div>
          <div className="cred" onClick={() => fill('engineer2')} style={{ cursor: 'pointer' }}>
            <span>{t('مهندسة: سارة')}</span><span>sara@agricore.app / demo1234</span>
          </div>
        </div>
      </div>
      </section>
     </div>
    </div>
  );
}
