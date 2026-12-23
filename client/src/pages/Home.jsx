import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { Icon, Spinner, Stat, ErrorBox, Empty } from '../components/ui.jsx';
import { money, num, num1, fmtDate } from '../lib.js';

export default function Home() {
  const { user } = useAuth();
  const { t: tr } = useI18n();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/dashboard').then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  const t = data.totals;

  return (
    <div className="stack">
      <div className="card hero-card">
        <div className="spread">
          <div>
            <h2>{tr('أهلاً،')} {user.name}</h2>
            <small>{tr(user.role === 'owner' ? 'كل مزارعك وأرقامها في مكان واحد' : 'المزارع المسندة إليك وشغلك عليها')}</small>
          </div>
          <span className="chip main"><Icon name="leaf" size={13} /> {num(t.farms)} {tr('مزرعة')}</span>
        </div>
      </div>

      <div className="grid stats">
        <Stat label={tr('مساحة المزارع')} value={num1(t.area) + ' ' + tr('فدان')} small />
        <Stat label={tr('الإيرادات (هذا العام)')} value={money(t.revenue)} tone="good" small />
        <Stat label={tr('المصروفات (هذا العام)')} value={money(t.expenses)} tone="bad" small />
        <Stat label={tr('إجمالي التكاليف')} value={money(t.totalCosts)} tone="bad" small />
        <Stat label={tr('الرصيد التشغيلي')} value={money(t.net)} tone={t.net >= 0 ? 'good' : 'bad'} small />
        <div className="sub" style={{ gridColumn: '1 / -1', fontSize: 12, lineHeight: 1.7 }}>
          الرصيد التشغيلي = الإيرادات − (المصروفات + تكلفة المبيدات + المشتريات + الرواتب المستحقة). مش ربح محاسبي ومش تدفق نقدي.
        </div>
      </div>

      <div className="grid stats">
        <Stat label={tr('زيارات آخر ٣٠ يوم')} value={num(t.visits30)} />
        <Stat label={tr('قيمة المخزون')} value={money(t.inventoryValue || 0)} small />
        <Stat label={tr('أصناف تحت حد التنبيه')} value={num(t.inventoryLow || 0)} tone={(t.inventoryLow || 0) > 0 ? 'bad' : ''} />
        <Stat label={tr('فواتير غير مدفوعة')} value={money(t.invoicesUnpaid || 0)} tone={(t.invoicesUnpaid || 0) > 0 ? 'bad' : ''} small />
      </div>
      <div className="grid stats">
        <Stat label={tr('مستحق رواتب هذا الشهر')} value={money(t.payrollDue || 0)} small />
        <Stat label={tr('مشتريات مسجلة')} value={money(t.purchasesTotal || 0)} small />
      </div>

      <div className="card pad0">
        <div className="cardhead" style={{ padding: '12px 14px 0' }}>
          <h2>{tr(user.role === 'owner' ? 'مزارعي' : 'المزارع المسندة إليّ')}</h2>
          <Link to="/farms" className="chip">{tr('عرض الكل')}</Link>
        </div>
        {data.farms.length === 0 ? <Empty text={tr('لا توجد مزارع بعد')} /> : (
          <div className="list">
            {data.farms.map((f) => (
              <Link key={f.id} to={'/farms/' + f.id} className="list-item" style={{ color: 'inherit' }}>
                <div>
                  <div className="main-txt">{f.name}</div>
                  <div className="sub">
                    {[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' ' + tr('فدان') : '', f.produce].filter(Boolean).join(' · ')}
                  </div>
                  {f.engineers?.length > 0 && <div className="sub">{tr('المهندس')}: {f.engineers.join(tr('، '))}</div>}
                </div>
                <div style={{ textAlign: 'left' }}>
                  <div className="amount pos">{money(f.revenue)}</div>
                  <div className="sub">{tr('مصروف')} {money(f.expenses)}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="card pad0">
        <div className="cardhead" style={{ padding: '12px 14px 0' }}>
          <h2>{tr('آخر النشاط')}</h2>
          <small>{tr('سجل غير قابل للتعديل')}</small>
        </div>
        {data.activity.length === 0 ? <Empty /> : (
          <div className="list">
            {data.activity.map((a, i) => (
              <div key={i} className="list-item">
                <div>
                  <div className="main-txt" style={{ fontSize: 13 }}>{a.summary}</div>
                  <div className="sub">{a.actorName} · {tr(a.actorRole === 'owner' ? 'صاحب المزرعة' : 'مهندس')} · {fmtDate(a.at)}</div>
                </div>
                <span className="chip">{tr(a.action === 'create' ? 'إضافة' : a.action === 'update' ? 'تعديل' : 'حذف')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
