import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Empty, ErrorBox, Icon, Spinner, Stat } from '../components/ui.jsx';
import { EXPENSE_CATEGORIES, fmtDate, money, num, num1 } from '../lib.js';
import { useI18n } from '../i18n.jsx';

export default function Engineer() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('visits');

  useEffect(() => { api('/engineer/me').then(setData).catch((e) => setErr(e.message)); }, []);

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  const s = data.stats;

  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <div className="row">
            <div className="avatar">{data.profile.name.slice(0, 1)}</div>
            <div>
              <h2>{data.profile.name}</h2>
              <small>{[data.profile.title, data.profile.specialty, data.profile.phone].filter(Boolean).join(' · ')}</small>
            </div>
          </div>
          <Link className="btn btn-sm" to="/reports/engineer/me"><Icon name="chart" size={15} /> {t('تقرير شغلي')}</Link>
        </div>
        <div className="grid stats" style={{ marginTop: 12 }}>
          <Stat label="مزارع مسندة" value={num(s.farms)} small />
          <Stat label="زيارات" value={num(s.visits)} small />
          <Stat label="ساعات عمل" value={num1(s.hours)} small />
          <Stat label="مبيدات سجلتها" value={num(s.pesticides)} small />
          <Stat label="آخر زيارة" value={s.lastVisit ? fmtDate(s.lastVisit) : '—'} small />
        </div>
      </div>

      <div className="card pad0">
        <div className="cardhead" style={{ padding: '12px 14px 0' }}><h2>{t('المزارع المسندة إليّ')}</h2></div>
        {data.farms.length === 0 ? <Empty text="لا مزارع مسندة" /> : (
          <div className="list">
            {data.farms.map((f) => (
              <Link key={f._id} to={'/farms/' + f._id} className="list-item" style={{ color: 'inherit' }}>
                <div>
                  <div className="main-txt">{f.name}</div>
                  <div className="sub">{[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' فدان' : '', f.produce].filter(Boolean).join(' · ')}</div>
                </div>
                <Icon name="back" size={16} />
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="tabs">
        {[['visits', 'زياراتي'], ['pesticides', 'المبيدات'], ['expenses', 'مصاريف سجلتها'], ['activity', 'سجل العمليات']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      <div className="card pad0">
        {tab === 'visits' && (data.visits.length === 0 ? <Empty text="لا زيارات" /> : (
          <div className="list">
            {data.visits.map((v) => (
              <div key={v._id} className="list-item">
                <div>
                  <div className="main-txt">{v.purpose || 'زيارة'}</div>
                  <div className="sub">{v.farm?.name} · {fmtDate(v.date)} · {num1(v.durationHours)} ساعة</div>
                  {v.observations && <div className="sub">{v.observations}</div>}
                </div>
                {v.nextVisitDate && <span className="chip">القادمة {fmtDate(v.nextVisitDate)}</span>}
              </div>
            ))}
          </div>
        ))}

        {tab === 'pesticides' && (data.pesticides.length === 0 ? <Empty text="لا مبيدات" /> : (
          <div className="list">
            {data.pesticides.map((p) => (
              <div key={p._id} className="list-item">
                <div>
                  <div className="main-txt">{p.productName}</div>
                  <div className="sub">{p.farm?.name} · {fmtDate(p.applicationDate)} · {num1(p.doseAmount)} {p.doseUnit} · {num1(p.areaFeddan)} فدان</div>
                </div>
                <div className="amount neg">{money(p.cost)}</div>
              </div>
            ))}
          </div>
        ))}

        {tab === 'expenses' && (data.expenses.length === 0 ? <Empty text="لا مصاريف" /> : (
          <div className="list">
            {data.expenses.map((e) => (
              <div key={e._id} className="list-item">
                <div>
                  <div className="main-txt">{e.description}</div>
                  <div className="sub">{e.farm?.name} · {EXPENSE_CATEGORIES[e.category]} · {fmtDate(e.date)}</div>
                </div>
                <div className="amount neg">{money(e.amount)}</div>
              </div>
            ))}
          </div>
        ))}

        {tab === 'activity' && (data.activity.length === 0 ? <Empty /> : (
          <div className="list">
            {data.activity.map((a) => (
              <div key={a._id} className="list-item">
                <div>
                  <div className="main-txt" style={{ fontSize: 13 }}>{a.summary}</div>
                  <div className="sub">{fmtDate(a.at)}</div>
                </div>
                <span className="chip">{a.action === 'create' ? 'إضافة' : a.action === 'update' ? 'تعديل' : 'حذف'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
