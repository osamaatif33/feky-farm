import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, Icon, Spinner } from '../components/ui.jsx';
import { num1 } from '../lib.js';
import { useI18n } from '../i18n.jsx';

export default function Reports() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [farms, setFarms] = useState(null);
  const [team, setTeam] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/farms').then((d) => setFarms(d.farms)).catch((e) => setErr(e.message));
    if (user.role === 'owner') api('/team/engineers').then(setTeam).catch(() => {});
  }, [user.role]);

  if (err) return <ErrorBox text={err} />;
  if (!farms) return <Spinner />;

  return (
    <div className="stack">
      <h2>{t('التقارير')}</h2>

      {user.role === 'owner' && (
        <Link to="/reports/owner" className="card" style={{ color: 'inherit' }}>
          <div className="spread">
            <div>
              <h3>{t('التقرير الشامل لكل المزارع')}</h3>
              <small>{t('دخل وإخراج ومصروف لكل مزرعة وللإجمالي، ومين عمل إيه')}</small>
            </div>
            <span className="chip main"><Icon name="chart" size={13} /> PDF</span>
          </div>
        </Link>
      )}

      <div className="section-title">{t('تقارير المزارع')}</div>
      {farms.length === 0 ? <div className="card"><Empty text="لا مزارع" /></div> : (
        <div className="grid two">
          {farms.map((f) => (
            <div key={f._id} className="card">
              <h3>{f.name}</h3>
              <small>{[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' فدان' : ''].filter(Boolean).join(' · ')}</small>
              <div className="row" style={{ marginTop: 10 }}>
                <Link className="btn btn-sm btn-soft" to={'/reports/farm/' + f._id}>{t('التقرير الشامل')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/pesticides'}>{t('مبيدات')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/inventory'}>{t('مخزون')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/purchases'}>{t('مشتريات')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/payroll'}>{t('رواتب')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/invoices'}>{t('فواتير')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/expenses'}>{t('مصاريف')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/visits'}>{t('زيارات')}</Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {user.role === 'owner' && (
        <>
          <div className="section-title">{t('تقارير المهندسين')}</div>
          <div className="grid two">
            {(team?.engineers || []).map((e) => (
              <div key={e.id} className="card">
                <h3>{e.name}</h3>
                <small>{[e.title, e.specialty].filter(Boolean).join(' · ')}</small>
                <div className="sub" style={{ marginTop: 6, fontSize: 12 }}>
                  مزارع: {(e.farms || []).map((f) => f.name).join('، ') || 'لا مزارع'}
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <Link className="btn btn-sm btn-soft" to={'/reports/engineer/' + e.id}>{t('تقرير شغله')}</Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {user.role === 'engineer' && (
        <Link to="/reports/engineer/me" className="card" style={{ color: 'inherit' }}>
          <div className="spread">
            <div>
              <h3>{t('تقرير شغلي')}</h3>
              <small>{t('كل زياراتي والمبيدات اللي سجلتها')}</small>
            </div>
            <span className="chip main"><Icon name="chart" size={13} /> PDF</span>
          </div>
        </Link>
      )}
    </div>
  );
}
