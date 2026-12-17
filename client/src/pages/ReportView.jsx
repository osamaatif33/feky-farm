import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, Icon, PdfButton, Spinner } from '../components/ui.jsx';
import { AuthImage } from '../components/photos.jsx';
import { EXPENSE_CATEGORIES, INVENTORY_CATEGORIES, WAREHOUSE_CATEGORIES, fmtDate, money, num, num1, isoDay } from '../lib.js';
import { useI18n } from '../i18n.jsx';
import { tr } from '../lib.js';

const SECTION_TITLES = {
  pesticides: 'تقرير المبيدات',
  inventory: 'تقرير المخزون',
  purchases: 'تقرير المشتريات',
  payroll: 'تقرير الرواتب',
  invoices: 'تقرير الفواتير',
  expenses: 'تقرير المصاريف',
  revenues: 'تقرير الإيرادات',
  visits: 'تقرير الزيارات'
};
const CATEGORIES = { seed: 'تقاوي', fertilizer: 'أسمدة', pesticide: 'مبيدات', feed: 'علف', part: 'قطع غيار', other: 'أخرى' };

function RHead({ title, sub }) {
  return (
    <div className="rhead">
      <div>
        <h1>{title}</h1>
        <small>{sub}</small>
      </div>
      <div style={{ textAlign: 'left' }}>
        <div style={{ fontWeight: 800, color: 'var(--main)' }}>AgriCore</div>
        <small>Farm Management</small>
      </div>
    </div>
  );
}

function RFoot({ range }) {
  const { t: tr } = useI18n();
  return (
    <div className="foot">
      <span>{tr('AgriCore — نظام إدارة المزارع')}</span>
      <span>الفترة: {range.from ? fmtDate(range.from) : 'من البداية'} — {range.to ? fmtDate(range.to) : 'حتى اليوم'}</span>
    </div>
  );
}

export default function ReportView({ kind }) {
  const { t: tr } = useI18n();
  const { id, section } = useParams();
  const { user } = useAuth();
  const ref = useRef(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const targetId = kind === 'engineer' && id === 'me' ? user.id : id;

  useEffect(() => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString() ? '?' + q.toString() : '';
    let url = '';
    if (kind === 'owner') url = '/reports/owner' + qs;
    else if (kind === 'engineer') url = '/reports/engineer/' + targetId + qs;
    else url = '/reports/farm/' + id + qs;
    setErr('');
    api(url).then(setData).catch((e) => setErr(e.message));
  }, [kind, id, from, to, targetId]);

  const filename = useMemo(() => {
    const base = kind === 'owner' ? 'تقرير-كل-المزارع' : kind === 'engineer' ? 'تقرير-مهندس' : kind === 'section' ? 'تقرير-' + (SECTION_TITLES[section] || 'قسم') : 'تقرير-مزرعة';
    return base + '-' + isoDay(new Date()) + '.pdf';
  }, [kind, section]);

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  const range = { from: from || null, to: to || null };

  return (
    <div className="stack">
      <div className="spread noprint">
        <div className="row">
          <Link className="btn btn-sm" to="/reports">{tr('رجوع')}</Link>
          <h2>{kind === 'owner' ? 'تقرير كل المزارع' : kind === 'engineer' ? 'تقرير المهندس' : kind === 'section' ? SECTION_TITLES[section] : 'تقرير المزرعة'}</h2>
        </div>
        <div className="noprint" style={{ alignItems: 'center' }}>
          <PdfButton targetRef={ref} filename={filename} />
        </div>
      </div>

      <div className="card noprint">
        <div className="formgrid">
          <div className="field"><label>{tr('من تاريخ')}</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field"><label>{tr('إلى تاريخ')}</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={() => { const d = new Date(); setFrom(new Date(d.getFullYear(), 0, 1).toISOString().slice(0, 10)); setTo(d.toISOString().slice(0, 10)); }}>{tr('هذا العام')}</button>
          <button className="btn btn-sm" onClick={() => { const d = new Date(); setFrom(new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)); setTo(d.toISOString().slice(0, 10)); }}>{tr('هذا الشهر')}</button>
          <button className="btn btn-sm" onClick={() => { setFrom(''); setTo(''); }}>{tr('كل الفترات')}</button>
        </div>
      </div>

      <div className="report printdoc" ref={ref}>
        {kind === 'owner' && <OwnerReport data={data} range={range} />}
        {kind === 'farm' && <FarmReport report={data.report} modules={data.modules} range={range} />}
        {kind === 'section' && <SectionReport report={data.report} modules={data.modules} section={section} range={range} />}
        {kind === 'engineer' && <EngineerReport data={data} range={range} />}
        <RFoot range={range} />
      </div>
    </div>
  );
}

function OwnerReport({ data, range }) {
  const { t: tr } = useI18n();
  const t = data.totals;
  return (
    <>
      <RHead title="تقرير شامل لكل المزارع" sub={'صاحب المزرعة: ' + data.owner.name} />
      <div className="totals">
        <div className="stat"><div className="k">{tr('الداخل (إيرادات)')}</div><div className="v good">{money(t.revenue)}</div></div>
        <div className="stat"><div className="k">{tr('الخارج (مصروفات)')}</div><div className="v bad">{money(t.expenses)}</div></div>
        <div className="stat"><div className="k">{tr('إجمالي التكاليف')}</div><div className="v bad">{money(t.totalCosts)}</div></div>
        <div className="stat"><div className="k">{tr('الرصيد التشغيلي')}</div><div className="v">{money(t.net)}</div></div>
        <div className="stat"><div className="k">{tr('المساحة')}</div><div className="v">{num1(t.area)} فدان</div></div>
        <div className="stat"><div className="k">{tr('تكلفة المبيدات')}</div><div className="v">{money(t.pesticideCost)}</div></div>
        <div className="stat"><div className="k">{tr('قيمة المخزون')}</div><div className="v">{money(t.warehouseValue)}</div></div>
        <div className="stat"><div className="k">{tr('عدد الزيارات')}</div><div className="v">{num(t.visits)}</div></div>
        <div className="stat"><div className="k">{tr('عدد المزارع')}</div><div className="v">{num(data.farms.length)}</div></div>
      </div>
      <div className="sub" style={{ fontSize: 11, lineHeight: 1.7, margin: '4px 0 10px' }}>
        الرصيد التشغيلي = الداخل − إجمالي التكاليف (المصروفات + المبيدات + المشتريات + الرواتب المستحقة). مش ربح محاسبي ومش تدفق نقدي:
        فاتورة الشراء بتتحسب كاملة حتى لو لسه ما اتدفعتش، والسلفة بتتخصم من مستحقات العمال.
      </div>

      <div className="rsec">
        <h2>{tr('مزرعة بمزرعة')}</h2>
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>{tr('المزرعة')}</th><th>{tr('المساحة')}</th><th>{tr('المهندس')}</th><th>{tr('الداخل')}</th><th>{tr('الخارج')}</th><th>{tr('إجمالي التكاليف')}</th><th>{tr('الرصيد التشغيلي')}</th><th>{tr('المبيدات')}</th><th>{tr('الزيارات')}</th><th>{tr('قيمة المخزون')}</th></tr>
            </thead>
            <tbody>
              {data.farms.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>{num1(f.areaFeddan)} فدان</td>
                  <td>{f.engineers.join('، ') || '—'}</td>
                  <td>{money(f.revenue)}</td>
                  <td>{money(f.expenses)}</td>
                  <td>{money(f.totalCosts)}</td>
                  <td>{money(f.net)}</td>
                  <td>{money(f.pesticideCost)}</td>
                  <td>{num(f.visits)}</td>
                  <td>{money(f.warehouseValue)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>{tr('الإجمالي')}</td><td>{num1(t.area)} فدان</td><td></td>
                <td>{money(t.revenue)}</td><td>{money(t.expenses)}</td><td>{money(t.totalCosts)}</td><td>{money(t.net)}</td>
                <td>{money(t.pesticideCost)}</td><td>{num(t.visits)}</td><td>{money(t.warehouseValue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {data.moduleRows && (
        <div className="rsec">
          <h2>{tr('المخزون والمشتريات والرواتب والفواتير')}</h2>
          <div className="tablewrap">
            <table>
              <thead><tr><th>{tr('المزرعة')}</th><th>{tr('قيمة المخزون')}</th><th>{tr('تحت الحد')}</th><th>{tr('المشتريات')}</th><th>{tr('مدفوع للعميل')}</th><th>{tr('غير مدفوع')}</th><th>{tr('مستحق رواتب')}</th></tr></thead>
              <tbody>
                {data.moduleRows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td><td>{money(r.inventoryValue)}</td><td>{num(r.lowStockCount)}</td>
                    <td>{money(r.purchasesTotal)}</td><td>{money(r.paidTotal)}</td><td>{money(r.unpaidTotal)}</td><td>{money(r.payrollDue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>{tr('الإجمالي')}</td><td>{money(data.modulesTotal.inventoryValue)}</td><td>{num(data.modulesTotal.lowStockCount)}</td>
                  <td>{money(data.modulesTotal.purchasesTotal)}</td><td>{money(data.modulesTotal.paidTotal)}</td>
                  <td>{money(data.modulesTotal.unpaidTotal)}</td><td>{money(data.modulesTotal.payrollDue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <div className="rsec">
        <h2>{tr('مين عمل إيه')}</h2>
        <div className="tablewrap">
          <table>
            <thead><tr><th>{tr('الاسم')}</th><th>{tr('الدور')}</th><th>{tr('عدد العمليات المسجلة')}</th><th>{tr('آخر عملية')}</th></tr></thead>
            <tbody>
              {data.activityByActor.length === 0 && <tr><td colSpan="4">{tr('لا يوجد نشاط')}</td></tr>}
              {data.activityByActor.map((a, i) => (
                <tr key={i}><td>{a.name}</td><td>{a.role === 'owner' ? 'صاحب المزرعة' : 'مهندس'}</td><td>{num(a.count)}</td><td>{fmtDate(a.last)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rsec">
        <h2>{tr('آخر العمليات')}</h2>
        <div className="tablewrap">
          <table>
            <thead><tr><th>{tr('التاريخ')}</th><th>{tr('الشخص')}</th><th>{tr('العملية')}</th></tr></thead>
            <tbody>
              {data.activity.slice(0, 30).map((a, i) => (
                <tr key={i}><td>{fmtDate(a.at)}</td><td>{a.actorName}</td><td className="wrap">{a.summary}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function FarmReport({ report, modules, range }) {
  const { t: tr } = useI18n();
  const t = report.totals;
  const f = report.farm;
  return (
    <>
      <RHead title={'تقرير مزرعة ' + f.name} sub={[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' فدان' : '', f.produce].filter(Boolean).join(' · ')} />
      <div className="totals">
        <div className="stat"><div className="k">{tr('الداخل')}</div><div className="v good">{money(t.revenue)}</div></div>
        <div className="stat"><div className="k">{tr('الخارج')}</div><div className="v bad">{money(t.expenses)}</div></div>
        <div className="stat"><div className="k">{tr('الرصيد التشغيلي')}</div><div className="v">{money(t.net)}</div></div>
        <div className="stat"><div className="k">{tr('تكلفة المبيدات')}</div><div className="v">{money(t.pesticideCost)}</div></div>
        <div className="stat"><div className="k">{tr('قيمة المخزون')}</div><div className="v">{money(t.warehouseValue)}</div></div>
        <div className="stat"><div className="k">{tr('الزيارات')}</div><div className="v">{num(t.visits)}</div></div>
        <div className="stat"><div className="k">{tr('ساعات الزيارات')}</div><div className="v">{num1(t.visitHours)}</div></div>
        <div className="stat"><div className="k">{tr('المهندسون')}</div><div className="v" style={{ fontSize: 12 }}>{f.engineers.join('، ') || '—'}</div></div>
      </div>
      <div className="sub" style={{ fontSize: 11, lineHeight: 1.7, margin: '4px 0 10px' }}>
        الرصيد التشغيلي = الداخل − إجمالي التكاليف (المصروفات + المبيدات + المشتريات + الرواتب المستحقة). مش ربح محاسبي ومش تدفق نقدي:
        فاتورة الشراء بتتحسب كاملة حتى لو لسه ما اتدفعتش، والسلفة بتتخصم من مستحقات العمال.
      </div>

      <div className="rsec">
        <h2>{tr('بيانات المزرعة')}</h2>
        <div className="tablewrap">
          <table>
            <tbody>
              <tr><th>{tr('التربة')}</th><td>{f.soilType || '—'}</td><th>{tr('الري')}</th><td>{f.waterSource || '—'}</td></tr>
              <tr><th>{tr('المحاصيل')}</th><td colSpan="3" className="wrap">{(f.crops || []).map((c) => c.name + ' (' + num1(c.areaFeddan) + ' فدان)').join('، ') || '—'}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <SectionTable title="المبيدات" rows={report.pesticides} empty="لا مبيدات في الفترة"
        head={['التاريخ', 'المبيد', 'المادة الفعالة', 'الآفة', 'الجرعة', 'المساحة', 'فترة الأمان', 'الحصاد', 'التكلفة']}
        render={(p) => [fmtDate(p.applicationDate), p.productName, p.activeIngredient, p.targetPest,
          (num1(p.doseAmount) + ' ' + p.doseUnit).trim(), num1(p.areaFeddan) + ' فدان',
          num(p.safetyPeriodDays) + ' يوم', fmtDate(p.harvestDate), money(p.cost)]} />

      <SectionTable title="المخزون" rows={report.warehouse} empty="لا أصناف في المخزن"
        head={['الصنف', 'التصنيف', 'الكمية', 'سعر الوحدة', 'القيمة', 'المورد']}
        render={(w) => [w.name, INVENTORY_CATEGORIES[w.category] || WAREHOUSE_CATEGORIES[w.category] || w.category, num1(w.quantity) + ' ' + w.unit,
          money(w.unitPrice), money(Number(w.quantity) * Number(w.unitPrice)), w.supplier || '—']}
        total={'قيمة المخزون: ' + money(t.warehouseValue)} />

      <SectionTable title="المصاريف" rows={report.expenses} empty="لا مصاريف في الفترة"
        head={['التاريخ', 'البند', 'الوصف', 'مدفوع لـ', 'المبلغ']}
        render={(e) => [fmtDate(e.date), EXPENSE_CATEGORIES[e.category] || e.category, e.description, e.paidTo || '—', money(e.amount)]}
        total={'الإجمالي: ' + money(t.expenses)} />

      <SectionTable title="الإيرادات" rows={report.revenues} empty="لا إيرادات في الفترة"
        head={['التاريخ', 'المحصول', 'الكمية', 'المشتري', 'المبلغ']}
        render={(r) => [fmtDate(r.date), r.crop, num1(r.quantity) + ' ' + r.unit, r.buyer || '—', money(r.amount)]}
        total={'الإجمالي: ' + money(t.revenue)} />

      <SectionTable title="الزيارات" rows={report.visits} empty="لا زيارات في الفترة"
        head={['التاريخ', 'المهندس', 'الغرض', 'ما تم', 'المدة']}
        render={(v) => [fmtDate(v.date), v.engineer?.name || '—', v.purpose || '—', v.actions || v.observations || '—', num1(v.durationHours) + ' ساعة']} />

      {modules && (
        <>
          <SectionTable title="المخزون" rows={modules.inventory} empty="لا أصناف"
            head={['الصنف', 'التصنيف', 'الكمية', 'سعر الوحدة', 'القيمة', 'حد التنبيه']}
            render={(i) => [i.name, CATEGORIES[i.category] || '—', num1(i.quantity) + ' ' + i.unit, money(i.unitPrice), money(Number(i.quantity) * Number(i.unitPrice)), num1(i.minQuantity) + ' ' + i.unit]}
            total={'قيمة المخزون: ' + money(modules.totals.inventoryValue)} />
          <SectionTable title="المشتريات" rows={modules.purchases} empty="لا فواتير شراء"
            head={['التاريخ', 'المورد', 'رقم الفاتورة', 'البنود', 'الإجمالي', 'الحالة']}
            render={(p) => [fmtDate(p.date), p.supplierName, p.invoiceNo || '—', (p.items || []).map((l) => l.name + ' ' + num1(l.quantity) + ' ' + l.unit).join(' · '), money(p.total), p.paid ? 'مدفوعة' : 'غير مدفوعة']}
            total={'إجمالي المشتريات: ' + money(modules.totals.purchasesTotal)} />
          <SectionTable title="الرواتب (الشهر الحالي)" rows={modules.payroll} empty="لا عمال"
            head={['العامل', 'أيام الحضور', 'الأساسي', 'مكافآت', 'سلف', 'خصومات', 'الصافي']}
            render={(r) => [r.worker.name, num1(r.days), money(r.base), money(r.bonus), money(r.advances), money(r.deductions), money(r.net)]}
            total={'إجمالي المستحق: ' + money(modules.totals.payrollDue)} />
          <SectionTable title="الفواتير" rows={modules.invoices} empty="لا فواتير"
            head={['الفاتورة', 'العميل', 'التاريخ', 'الإجمالي', 'الحالة']}
            render={(v) => [v.invoiceNo || '—', v.customerName, fmtDate(v.date), money(v.total), v.status === 'paid' ? 'مدفوعة' : 'غير مدفوعة']}
            total={'مدفوع: ' + money(modules.totals.paidTotal) + ' — غير مدفوع: ' + money(modules.totals.unpaidTotal)} />
        </>
      )}

      {modules && modules.photos && modules.photos.length > 0 && (
        <div className="rsec">
          <h2>الصور ({modules.photos.length})</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {modules.photos.map((p) => (
              <div key={p.id}>
                <AuthImage url={p.url} style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 8, display: 'block' }} />
                <div style={{ fontSize: 10.5, color: 'var(--soft)', marginTop: 2 }}>
                  {(p.title || 'صورة') + ' · ' + fmtDate(p.date) + ' · ' + (p.uploaderName || '')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <SectionTable title="آخر العمليات" rows={report.activity.slice(0, 25)} empty="لا نشاط"
        head={['التاريخ', 'الشخص', 'العملية']}
        render={(a) => [fmtDate(a.at), a.actorName, a.summary]} />
    </>
  );
}

function SectionReport({ report, modules, section, range }) {
  const { t: tr } = useI18n();
  const f = report.farm;
  const t = report.totals;
  const mt = (modules && modules.totals) || {};
  const map = {
    pesticides: { title: 'المبيدات', rows: report.pesticides, head: ['التاريخ', 'المبيد', 'المادة الفعالة', 'الآفة', 'الجرعة', 'المساحة', 'فترة الأمان', 'التكلفة'], render: (p) => [fmtDate(p.applicationDate), p.productName, p.activeIngredient, p.targetPest, (num1(p.doseAmount) + ' ' + p.doseUnit).trim(), num1(p.areaFeddan) + ' فدان', num(p.safetyPeriodDays) + ' يوم', money(p.cost)], total: 'إجمالي تكلفة المبيدات: ' + money(t.pesticideCost) },
    warehouse: { title: 'المخزون', rows: report.warehouse, head: ['الصنف', 'التصنيف', 'الكمية', 'سعر الوحدة', 'القيمة', 'المورد'], render: (w) => [w.name, INVENTORY_CATEGORIES[w.category] || WAREHOUSE_CATEGORIES[w.category] || w.category, num1(w.quantity) + ' ' + w.unit, money(w.unitPrice), money(Number(w.quantity) * Number(w.unitPrice)), w.supplier || '—'], total: 'قيمة المخزون: ' + money(t.warehouseValue) },
    expenses: { title: 'المصاريف', rows: report.expenses, head: ['التاريخ', 'البند', 'الوصف', 'مدفوع لـ', 'المبلغ'], render: (e) => [fmtDate(e.date), EXPENSE_CATEGORIES[e.category] || e.category, e.description, e.paidTo || '—', money(e.amount)], total: 'إجمالي المصاريف: ' + money(t.expenses) },
    revenues: { title: 'الإيرادات', rows: report.revenues, head: ['التاريخ', 'المحصول', 'الكمية', 'المشتري', 'المبلغ'], render: (r) => [fmtDate(r.date), r.crop, num1(r.quantity) + ' ' + r.unit, r.buyer || '—', money(r.amount)], total: 'إجمالي الإيرادات: ' + money(t.revenue) },
    visits: { title: 'الزيارات', rows: report.visits, head: ['التاريخ', 'المهندس', 'الغرض', 'ما تم', 'المدة'], render: (v) => [fmtDate(v.date), v.engineer?.name || '—', v.purpose || '—', v.actions || v.observations || '—', num1(v.durationHours) + ' ساعة'], total: 'عدد الزيارات: ' + num(t.visits) },
    inventory: { title: 'المخزون', rows: (modules && modules.inventory) || [], head: ['الصنف', 'التصنيف', 'الكمية', 'سعر الوحدة', 'القيمة', 'حد التنبيه'], render: (i) => [i.name, CATEGORIES[i.category] || '—', num1(i.quantity) + ' ' + i.unit, money(i.unitPrice), money(Number(i.quantity) * Number(i.unitPrice)), num1(i.minQuantity) + ' ' + i.unit], total: 'قيمة المخزون: ' + money(mt.inventoryValue || 0) },
    purchases: { title: 'المشتريات', rows: (modules && modules.purchases) || [], head: ['التاريخ', 'المورد', 'رقم الفاتورة', 'البنود', 'الإجمالي', 'الحالة'], render: (p) => [fmtDate(p.date), p.supplierName, p.invoiceNo || '—', (p.items || []).map((l) => l.name + ' ' + num1(l.quantity) + ' ' + l.unit).join(' · '), money(p.total), p.paid ? 'مدفوعة' : 'غير مدفوعة'], total: 'إجمالي المشتريات: ' + money(mt.purchasesTotal || 0) },
    payroll: { title: 'الرواتب', rows: (modules && modules.payroll) || [], head: ['العامل', 'أيام الحضور', 'الأساسي', 'مكافآت', 'سلف', 'خصومات', 'الصافي'], render: (r) => [r.worker.name, num1(r.days), money(r.base), money(r.bonus), money(r.advances), money(r.deductions), money(r.net)], total: 'إجمالي المستحق: ' + money(mt.payrollDue || 0) },
    invoices: { title: 'الفواتير', rows: (modules && modules.invoices) || [], head: ['الفاتورة', 'العميل', 'التاريخ', 'الإجمالي', 'الحالة'], render: (v) => [v.invoiceNo || '—', v.customerName, fmtDate(v.date), money(v.total), v.status === 'paid' ? 'مدفوعة' : 'غير مدفوعة'], total: 'مدفوع: ' + money(mt.paidTotal || 0) + ' — غير مدفوع: ' + money(mt.unpaidTotal || 0) }
  };
  const cfg = map[section];
  if (!cfg) return <div className="empty">{tr('قسم غير معروف')}</div>;
  return (
    <>
      <RHead title={SECTION_TITLES[section] + ' — ' + f.name} sub={[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' فدان' : ''].filter(Boolean).join(' · ')} />
      <div className="rsec">
        <SectionTable title={tr(cfg.title)} rows={cfg.rows} head={cfg.head} render={cfg.render} total={cfg.total} empty="لا سجلات في الفترة" />
      </div>
    </>
  );
}

function EngineerReport({ data, range }) {
  const { t: tr } = useI18n();
  const t = data.totals;
  return (
    <>
      <RHead title={'تقرير شغل المهندس ' + data.engineer.name} sub={[data.engineer.title, data.engineer.specialty, data.engineer.phone].filter(Boolean).join(' · ')} />
      <div className="totals">
        <div className="stat"><div className="k">{tr('المزارع المسندة')}</div><div className="v">{num(t.farms)}</div></div>
        <div className="stat"><div className="k">{tr('الزيارات')}</div><div className="v">{num(t.visits)}</div></div>
        <div className="stat"><div className="k">{tr('ساعات العمل')}</div><div className="v">{num1(t.hours)}</div></div>
        <div className="stat"><div className="k">{tr('المبيدات المسجلة')}</div><div className="v">{num(t.pesticides)}</div></div>
        <div className="stat"><div className="k">{tr('تكلفة المبيدات')}</div><div className="v">{money(t.pesticideCost)}</div></div>
        <div className="stat"><div className="k">{tr('مصاريف سجلها')}</div><div className="v">{money(t.expenseTotal)}</div></div>
        <div className="stat"><div className="k">{tr('عدد العمليات')}</div><div className="v">{num(t.actions)}</div></div>
      </div>

      <div className="rsec">
        <h2>{tr('المزارع المسندة')}</h2>
        <div className="tablewrap">
          <table>
            <thead><tr><th>{tr('المزرعة')}</th><th>{tr('المحافظة')}</th><th>{tr('المساحة')}</th></tr></thead>
            <tbody>
              {data.farms.map((f) => <tr key={f.id}><td>{f.name}</td><td>{f.governorate || '—'}</td><td>{num1(f.areaFeddan)} فدان</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>

      <SectionTable title="الزيارات" rows={data.visits} empty="لا زيارات"
        head={['التاريخ', 'المزرعة', 'الغرض', 'ما تم', 'المدة']}
        render={(v) => [fmtDate(v.date), v.farm?.name || '—', v.purpose || '—', v.actions || v.observations || '—', num1(v.durationHours) + ' ساعة']} />

      <SectionTable title="المبيدات المسجلة" rows={data.pesticides} empty="لا مبيدات"
        head={['التاريخ', 'المزرعة', 'المبيد', 'الجرعة', 'المساحة', 'التكلفة']}
        render={(p) => [fmtDate(p.applicationDate), p.farm?.name || '—', p.productName, (num1(p.doseAmount) + ' ' + p.doseUnit).trim(), num1(p.areaFeddan) + ' فدان', money(p.cost)]} />

      <SectionTable title="سجل العمليات" rows={data.activity.slice(0, 40)} empty="لا نشاط"
        head={['التاريخ', 'العملية']}
        render={(a) => [fmtDate(a.at), a.summary]} />
    </>
  );
}

function SectionTable({ title, rows, head, render, empty, total }) {
  return (
    <div className="rsec">
      <h2>{title}</h2>
      {(!rows || rows.length === 0) ? <div className="hint">{empty || 'لا بيانات'}</div> : (
        <div className="tablewrap">
          <table>
            <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>{render(r).map((c, j) => <td key={j} className={typeof c === 'string' && c.length > 40 ? 'wrap' : ''}>{c}</td>)}</tr>
              ))}
            </tbody>
            {total && <tfoot><tr><td colSpan={head.length}>{total}</td></tr></tfoot>}
          </table>
        </div>
      )}
    </div>
  );
}
