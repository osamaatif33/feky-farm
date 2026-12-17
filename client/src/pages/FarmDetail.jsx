import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, FormFields, Icon, Modal, Spinner, Stat } from '../components/ui.jsx';
import { FarmForm } from './Farms.jsx';
import { InventoryTab, PurchasesTab, PayrollTab, InvoicesTab } from './modules.jsx';
import { GalleryTab, PhotoPicker, uploadPhotos } from '../components/photos.jsx';
import {
  CROP_STATUS, ENTRY_FORMS, EXPENSE_CATEGORIES, WAREHOUSE_CATEGORIES,
  fmtDate, money, num, num1, today
} from '../lib.js';
import { useI18n } from '../i18n.jsx';
import { tr } from '../lib.js';

const TABS = [
  { key: 'overview', label: 'نظرة عامة' },
  { key: 'pesticides', label: 'المبيدات' },
  { key: 'inventory', label: 'المخزون', module: true },
  { key: 'purchases', label: 'المشتريات', module: true },
  { key: 'payroll', label: 'الرواتب', module: true },
  { key: 'invoices', label: 'الفواتير', module: true },
  { key: 'expenses', label: 'المصاريف' },
  { key: 'revenues', label: 'الإيرادات' },
  { key: 'visits', label: 'الزيارات' },
  { key: 'photos', label: 'الصور', module: true },
  { key: 'activity', label: 'السجل' },
  { key: 'team', label: 'المهندسون', ownerOnly: true }
];

export default function FarmDetail() {
  const { t } = useI18n();
  const { id } = useParams();
  const { user } = useAuth();
  const [farm, setFarm] = useState(null);
  const [totals, setTotals] = useState(null);
  const [canEdit, setCanEdit] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('overview');
  const [items, setItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [form, setForm] = useState(null);
  const [values, setValues] = useState({});
  const [saveErr, setSaveErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [editFarm, setEditFarm] = useState(false);
  const [team, setTeam] = useState(null);
  const [pendingPhotos, setPendingPhotos] = useState([]);

  const loadFarm = () => api('/farms/' + id).then((d) => {
    setFarm(d.farm); setTotals(d.totals); setCanEdit(d.canEdit);
  }).catch((e) => setErr(e.message));

  useEffect(() => { loadFarm(); }, [id]);

  useEffect(() => {
    if (tab === 'overview' || tab === 'team') return;
    if (TABS.find((t) => t.key === tab)?.module) return;
    setLoadingItems(true);
    api('/farms/' + id + '/' + tab).then((d) => setItems(d.items || [])).catch((e) => setErr(e.message)).finally(() => setLoadingItems(false));
  }, [tab, id]);

  useEffect(() => {
    if (tab !== 'team') return;
    api('/team/engineers').then(setTeam).catch((e) => setErr(e.message));
  }, [tab]);

  const tabs = useMemo(() => TABS.filter((t) => !t.ownerOnly || user.role === 'owner'), [user.role]);

  function openForm(kind) {
    const cfg = ENTRY_FORMS[kind];
    const init = {};
    for (const f of cfg.fields) init[f.name] = f.type === 'date' ? today() : f.type === 'select' ? f.options[0] : '';
    if (kind === 'pesticides') init.doseUnit = 'لتر/فدان';
    setValues(init);
    setSaveErr('');
    setPendingPhotos([]);
    setForm(kind);
  }

  async function checkDuplicate() {
    const amount = Number(values.amount || values.cost || 0);
    if (!amount || amount <= 0) return true;
    try {
      const q = '/farms/' + id + '/duplicate-check?amount=' + amount + '&date=' + (values.date || values.applicationDate || '');
      const { matches } = await api(q);
      const other = (matches || []).filter((m) => !(form === 'expenses' && m.kind === 'expense') && !(form === 'pesticides' && m.kind === 'pesticide'));
      if (!other.length) return true;
      const line = other.map((m) => '• ' + m.label + ' — ' + money(m.amount) + ' — ' + fmtDate(m.date)).join('\n');
      return confirm('فيه سجل تاني بنفس المبلغ تقريباً في آخر ٧ أيام:\n' + line + '\n\nلو ده نفس التكلفة، هتتحسب مرتين في الرصيد التشغيلي. متأكد إنك عايز تضيفها كمان؟');
    } catch (e) {
      return true;
    }
  }

  async function saveEntry() {
    setBusy(true); setSaveErr('');
    try {
      if ((form === 'expenses' || form === 'pesticides') && !(await checkDuplicate())) { setBusy(false); return; }
      const res = await api('/farms/' + id + '/' + form, { method: 'POST', body: values });
      const createdId = res && res.item ? res.item._id : undefined;
      if (pendingPhotos.length) {
        const kind = form === 'visits' ? 'visit' : form === 'expenses' ? 'expense' : 'gallery';
        await uploadPhotos(id, kind, pendingPhotos, { refId: createdId, date: values.date, title: values.purpose || values.description || '' });
        setPendingPhotos([]);
      }
      setForm(null);
      const d = await api('/farms/' + id + '/' + form);
      setItems(d.items || []);
      loadFarm();
    } catch (e) {
      setSaveErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(kind, itemId) {
    if (!confirm('حذف السجل نهائياً؟')) return;
    try {
      await api('/' + kind + '/' + itemId, { method: 'DELETE' });
      const d = await api('/farms/' + id + '/' + kind);
      setItems(d.items || []);
      loadFarm();
    } catch (e) { alert(e.message); }
  }

  async function assign(engineerId) {
    try {
      await api('/farms/' + id + '/engineers', { method: 'POST', body: { engineerId } });
      await loadFarm();
      const t = await api('/team/engineers');
      setTeam(t);
    } catch (e) { alert(e.message); }
  }

  async function unassign(engineerId) {
    try {
      await api('/farms/' + id + '/engineers/' + engineerId, { method: 'DELETE' });
      await loadFarm();
      const t = await api('/team/engineers');
      setTeam(t);
    } catch (e) { alert(e.message); }
  }

  if (err) return <ErrorBox text={err} />;
  if (!farm || !totals) return <Spinner />;

  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <div>
            <h2>{farm.name}</h2>
            <small>{[farm.governorate, farm.areaFeddan ? num1(farm.areaFeddan) + ' فدان' : '', farm.soilType, farm.waterSource].filter(Boolean).join(' · ')}</small>
          </div>
          <div className="row">
            <Link className="btn btn-sm" to={'/reports/farm/' + id}><Icon name="chart" size={15} /> {t('تقرير المزرعة')}</Link>
            {canEdit && <button className="btn btn-sm" onClick={() => setEditFarm(true)}><Icon name="edit" size={15} /> {t('تعديل')}</button>}
          </div>
        </div>
        <div className="grid stats" style={{ marginTop: 12 }}>
          <Stat label="إيرادات" value={money(totals.revenue)} tone="good" small />
          <Stat label="إجمالي التكاليف" value={money(totals.totalCosts)} tone="bad" small />
          <Stat label="الرصيد التشغيلي" value={money(totals.net)} tone={totals.net >= 0 ? 'good' : 'bad'} small />
          <Stat label="مصروفات" value={money(totals.expenses)} small />
          <Stat label="تكلفة المبيدات" value={money(totals.pesticideCost)} small />
          <Stat label="المشتريات" value={money(totals.purchasesTotal)} small />
          <Stat label="رواتب مستحقة" value={money(totals.payrollDue)} small />
          <Stat label="قيمة المخزون" value={money(totals.warehouseValue)} small />
          <Stat label="الزيارات" value={num(totals.visits)} small />
        </div>
        <div className="sub" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.7 }}>
          الرصيد التشغيلي = الإيرادات − (المصروفات + تكلفة المبيدات + المشتريات + الرواتب المستحقة). مش ربح محاسبي ومش تدفق نقدي:
          بيعتبر فاتورة الشراء مصروف كامل حتى لو لسه ما اتدفعتش، وبيخصم السلفة من مستحقات العمال.
        </div>
      </div>

      <div className="tabs">
        {tabs.map((t) => (
          <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{tr(t.label)}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="stack">
          <div className="card">
            <h2 style={{ marginBottom: 8 }}>{t('عن المزرعة')}</h2>
            <dl className="kv">
              <dt>{t('الوصف')}</dt><dd style={{ fontWeight: 400 }}>{farm.description || '—'}</dd>
              <dt>{t('تنتج')}</dt><dd>{farm.produce || '—'}</dd>
              <dt>{t('سنة الإنشاء')}</dt><dd>{farm.establishedYear || '—'}</dd>
              <dt>{t('ملاحظات')}</dt><dd style={{ fontWeight: 400 }}>{farm.notes || '—'}</dd>
            </dl>
          </div>
          <div className="card pad0">
            <div className="cardhead" style={{ padding: '12px 14px 0' }}><h2>{t('المحاصيل')}</h2></div>
            {(!farm.crops || farm.crops.length === 0) ? <Empty text="لا محاصيل مسجلة" /> : (
              <div className="tablewrap">
                <table>
                  <thead><tr><th>{t('المحصول')}</th><th>{t('المساحة')}</th><th>{t('الزراعة')}</th><th>{t('حصاد متوقع')}</th><th>{t('الحالة')}</th></tr></thead>
                  <tbody>
                    {farm.crops.map((c, i) => (
                      <tr key={i}>
                        <td>{c.name}</td><td>{num1(c.areaFeddan)} فدان</td>
                        <td>{fmtDate(c.plantingDate)}</td><td>{fmtDate(c.expectedHarvestDate)}</td>
                        <td><span className="chip main">{CROP_STATUS[c.status] || '—'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'inventory' && <InventoryTab farmId={id} canEdit={canEdit} onChanged={loadFarm} />}
      {tab === 'purchases' && <PurchasesTab farmId={id} canEdit={canEdit} onChanged={loadFarm} />}
      {tab === 'payroll' && <PayrollTab farmId={id} canEdit={canEdit} />}
      {tab === 'invoices' && <InvoicesTab farmId={id} canEdit={canEdit} onChanged={loadFarm} />}
      {tab === 'photos' && <GalleryTab farmId={id} canEdit={canEdit} />}

      {['pesticides', 'expenses', 'revenues', 'visits'].includes(tab) && (
        <div className="card pad0">
          <div className="spread" style={{ padding: '12px 14px' }}>
            <h2>{tr(tabs.find((t) => t.key === tab)?.label)}</h2>
            <div className="row">
              <Link className="btn btn-sm" to={'/reports/farm/' + id + '/' + tab}>{t('تقرير القسم')}</Link>
              <button className="btn btn-main btn-sm" onClick={() => openForm(tab)}><Icon name="plus" size={15} /> {t('إضافة')}</button>
            </div>
          </div>
          {loadingItems ? <Spinner /> : items.length === 0 ? <Empty text="لا توجد سجلات" /> : (
            <div className="list">
              {items.map((it) => <EntryRow key={it._id} kind={tab} item={it} onDelete={user.role === 'owner' ? () => removeEntry(tab, it._id) : null} />)}
            </div>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="card pad0">
          <div className="cardhead" style={{ padding: '12px 14px 0' }}>
            <h2>{t('سجل النشاط')}</h2><small>{t('سجل غير قابل للتعديل')}</small>
          </div>
          {loadingItems ? <Spinner /> : items.length === 0 ? <Empty /> : (
            <div className="list">
              {items.map((a) => (
                <div key={a._id} className="list-item">
                  <div>
                    <div className="main-txt" style={{ fontSize: 13 }}>{a.summary}</div>
                    <div className="sub">{a.actorName} · {a.actorRole === 'owner' ? 'صاحب المزرعة' : 'مهندس'} · {fmtDate(a.at)}</div>
                  </div>
                  <span className="chip">{a.action === 'create' ? 'إضافة' : a.action === 'update' ? 'تعديل' : 'حذف'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'team' && (
        <div className="stack">
          <div className="card">
            <h2 style={{ marginBottom: 8 }}>{t('المهندسون المسندون لهذه المزرعة')}</h2>
            {farm.engineers?.length === 0 && <Empty text="لا يوجد مهندس مسند" />}
            <div className="list">
              {(farm.engineers || []).map((e) => (
                <div key={e._id} className="list-item">
                  <div>
                    <div className="main-txt">{e.name}</div>
                    <div className="sub">{[e.title, e.specialty, e.phone].filter(Boolean).join(' · ')}</div>
                  </div>
                  <button className="btn btn-danger btn-sm" onClick={() => unassign(e._id)}>{t('إزالة')}</button>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 8 }}>{t('إسناد مهندس')}</h2>
            <div className="field">
              <label>{t('اختر مهندساً')}</label>
              <select defaultValue="" onChange={(e) => { if (e.target.value) assign(e.target.value); }}>
                <option value="">{t('— اختر —')}</option>
                {(team?.engineers || []).filter((e) => !(farm.engineers || []).some((x) => x._id === e.id)).map((e) => (
                  <option key={e.id} value={e.id}>{e.name} — {e.specialty || 'مهندس زراعي'}</option>
                ))}
              </select>
            </div>
            <p className="hint">{t('المهندس يرى فقط المزارع المسندة إليه.')}</p>
          </div>
        </div>
      )}

      <Modal open={!!form} title={form ? ENTRY_FORMS[form].title : ''} onClose={() => setForm(null)}
        footer={<>
          <button className="btn btn-main" onClick={saveEntry} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button>
          <button className="btn" onClick={() => setForm(null)}>{t('إلغاء')}</button>
        </>}>
        {saveErr && <div className="err">{saveErr}</div>}
        {form && <FormFields fields={ENTRY_FORMS[form].fields} values={values} onChange={(k, v) => setValues((s) => ({ ...s, [k]: v }))} />}
        {form && ['visits', 'expenses'].includes(form) && (
          <PhotoPicker files={pendingPhotos} setFiles={setPendingPhotos} label="صور مع السجل (اختياري)" />
        )}
      </Modal>

      <FarmForm open={editFarm} initial={{ id, ...farm }} onClose={() => setEditFarm(false)} onSaved={loadFarm} />
    </div>
  );
}

function EntryRow({ kind, item, onDelete }) {
  const { t } = useI18n();
  let title = '';
  let sub = '';
  let amount = null;
  let tone = '';
  let date = '';

  if (kind === 'pesticides') {
    title = item.productName;
    sub = [item.activeIngredient, item.targetPest, item.doseAmount ? num1(item.doseAmount) + ' ' + item.doseUnit : '', item.areaFeddan ? num1(item.areaFeddan) + ' فدان' : '', item.safetyPeriodDays ? 'أمان ' + num(item.safetyPeriodDays) + ' يوم' : ''].filter(Boolean).join(' · ');
    amount = money(item.cost); date = item.applicationDate;
  } else if (kind === 'warehouse') {
    title = item.name;
    sub = [WAREHOUSE_CATEGORIES[item.category], item.supplier].filter(Boolean).join(' · ');
    amount = num1(item.quantity) + ' ' + item.unit;
    date = item.updatedAt;
  } else if (kind === 'expenses') {
    title = item.description;
    sub = [EXPENSE_CATEGORIES[item.category], item.paidTo].filter(Boolean).join(' · ');
    amount = money(item.amount); tone = 'neg'; date = item.date;
  } else if (kind === 'revenues') {
    title = item.crop;
    sub = [item.buyer, item.quantity ? num1(item.quantity) + ' ' + item.unit : ''].filter(Boolean).join(' · ');
    amount = money(item.amount); tone = 'pos'; date = item.date;
  } else {
    title = item.purpose || 'زيارة';
    sub = [item.engineer?.name, item.durationHours ? num1(item.durationHours) + ' ساعة' : '', item.observations].filter(Boolean).join(' · ');
    date = item.date;
  }

  const low = kind === 'warehouse' && Number(item.quantity) <= Number(item.minQuantity);

  return (
    <div className="list-item">
      <div style={{ minWidth: 0 }}>
        <div className="main-txt">{title} {low && <span className="chip bad">{t('تحت الحد')}</span>}</div>
        <div className="sub" style={{ maxWidth: 520 }}>{sub}</div>
        <div className="sub">{fmtDate(date)}</div>
      </div>
      <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
        {amount && <div className={'amount ' + tone}>{amount}</div>}
        {onDelete && <button className="iconbtn" title="حذف" onClick={onDelete}><Icon name="trash" size={14} /></button>}
      </div>
    </div>
  );
}
