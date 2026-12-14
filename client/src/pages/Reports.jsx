import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, Icon, Spinner } from '../components/ui.jsx';
import { num1 } from '../lib.js';

export default function Reports() {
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
      <h2>التقارير</h2>

      {user.role === 'owner' && (
        <Link to="/reports/owner" className="card" style={{ color: 'inherit' }}>
          <div className="spread">
            <div>
              <h3>التقرير الشامل لكل المزارع</h3>
              <small>دخل وإخراج ومصروف لكل مزرعة وللإجمالي، ومين عمل إيه</small>
            </div>
            <span className="chip main"><Icon name="chart" size={13} /> PDF</span>
          </div>
        </Link>
      )}

      <div className="section-title">تقارير المزارع</div>
      {farms.length === 0 ? <div className="card"><Empty text="لا مزارع" /></div> : (
        <div className="grid two">
          {farms.map((f) => (
            <div key={f._id} className="card">
              <h3>{f.name}</h3>
              <small>{[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' فدان' : ''].filter(Boolean).join(' · ')}</small>
              <div className="row" style={{ marginTop: 10 }}>
                <Link className="btn btn-sm btn-soft" to={'/reports/farm/' + f._id}>التقرير الشامل</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/pesticides'}>مبيدات</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/inventory'}>مخزون</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/purchases'}>مشتريات</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/payroll'}>رواتب</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/invoices'}>فواتير</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/expenses'}>مصاريف</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id + '/visits'}>زيارات</Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {user.role === 'owner' && (
        <>
          <div className="section-title">تقارير المهندسين</div>
          <div className="grid two">
            {(team?.engineers || []).map((e) => (
              <div key={e.id} className="card">
                <h3>{e.name}</h3>
                <small>{[e.title, e.specialty].filter(Boolean).join(' · ')}</small>
                <div className="sub" style={{ marginTop: 6, fontSize: 12 }}>
                  مزارع: {(e.farms || []).map((f) => f.name).join('، ') || 'لا مزارع'}
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <Link className="btn btn-sm btn-soft" to={'/reports/engineer/' + e.id}>تقرير شغله</Link>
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
              <h3>تقرير شغلي</h3>
              <small>كل زياراتي والمبيدات اللي سجلتها</small>
            </div>
            <span className="chip main"><Icon name="chart" size={13} /> PDF</span>
          </div>
        </Link>
      )}
    </div>
  );
}
