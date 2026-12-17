import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Empty, ErrorBox, Icon, Modal, PdfButton, Spinner } from '../components/ui.jsx';
import { fmtDate, money, num, num1, today } from '../lib.js';
import { PhotoPicker, uploadPhotos } from '../components/photos.jsx';
import { useI18n } from '../i18n.jsx';

const CATEGORIES = { seed: 'تقاوي', fertilizer: 'أسمدة', pesticide: 'مبيدات', feed: 'علف', part: 'قطع غيار', other: 'أخرى' };
const UNITS = ['كجم', 'لتر', 'شيكارة', 'طن', 'قطعة', 'متر', 'علبة', 'ساعة'];
const STATUS = { present: 'حاضر', half: 'نصف يوم', absent: 'غائب' };
const ADJ = { advance: 'سلفة', deduction: 'خصم', bonus: 'مكافأة' };

function useLoad(path, deps = []) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api(path).then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, deps);
  return { data, err, reload: load, setData };
}

/* ================= المخزون ================= */
export function InventoryTab({ farmId, canEdit, onChanged }) {
  const { t } = useI18n();
  const { data, err, reload } = useLoad('/farms/' + farmId + '/inventory', [farmId]);
  const moves = useLoad('/farms/' + farmId + '/movements', [farmId]);
  const [itemForm, setItemForm] = useState(null);
  const [moveForm, setMoveForm] = useState(null);
  const [movePhotos, setMovePhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  const items = data.items || [];
  const totalValue = items.reduce((a, i) => a + Number(i.value || 0), 0);
  const low = items.filter((i) => i.low);

  const saveItem = async () => {
    setBusy(true); setFormErr('');
    try {
      await api('/farms/' + farmId + '/inventory', { method: 'POST', body: itemForm });
      setItemForm(null); reload(); onChanged && onChanged();
    } catch (e) { setFormErr(e.message); } finally { setBusy(false); }
  };
  const saveMove = async () => {
    setBusy(true); setFormErr('');
    try {
      const res = await api('/farms/' + farmId + '/movements', { method: 'POST', body: moveForm });
      if (movePhotos.length) {
        await uploadPhotos(farmId, 'movement', movePhotos, { refId: res.movement && res.movement._id, date: moveForm.date, title: moveForm.reason || '' });
        setMovePhotos([]);
      }
      setMoveForm(null); reload(); moves.reload(); onChanged && onChanged();
    } catch (e) { setFormErr(e.message); } finally { setBusy(false); }
  };
  const removeItem = async (id) => {
    if (!confirm('حذف الصنف وكل حركاته؟')) return;
    try { await api('/inventory/' + id, { method: 'DELETE' }); reload(); moves.reload(); } catch (e) { alert(e.message); }
  };

  return (
    <div className="stack">
      <div className="grid stats">
        <div className="stat"><div className="k">{t('أصناف')}</div><div className="v">{num(items.length)}</div></div>
        <div className="stat"><div className="k">{t('قيمة المخزون')}</div><div className="v sm">{money(totalValue)}</div></div>
        <div className="stat"><div className="k">{t('تحت حد التنبيه')}</div><div className={'v ' + (low.length ? 'bad' : '')}>{num(low.length)}</div></div>
        <div className="stat"><div className="k">{t('حركات مسجلة')}</div><div className="v">{num((moves.data?.items || []).length)}</div></div>
      </div>

      {low.length > 0 && (
        <div className="card" style={{ borderColor: 'rgba(180,68,47,.35)' }}>
          <h3 style={{ marginBottom: 6 }}>{t('تنبيه: أصناف وصلت للحد الأدنى')}</h3>
          <div className="row">
            {low.map((i) => <span key={i._id} className="chip bad">{i.name}: {num1(i.quantity)} {i.unit}</span>)}
          </div>
        </div>
      )}

      <div className="card pad0">
        <div className="spread" style={{ padding: '12px 14px' }}>
          <h2>{t('الأصناف')}</h2>
          <div className="row">
            <button className="btn btn-sm" onClick={() => { setFormErr(''); setMovePhotos([]); setMoveForm({ itemId: items[0]?._id || '', type: 'out', quantity: '', date: today(), reason: '' }); }} disabled={items.length === 0}>
              <Icon name="box" size={15} /> {t('حركة مخزون')}
            </button>
            <button className="btn btn-main btn-sm" onClick={() => { setFormErr(''); setItemForm({ name: '', category: 'seed', unit: 'كجم', quantity: '', minQuantity: '', unitPrice: '', supplier: '', notes: '' }); }}>
              <Icon name="plus" size={15} /> {t('صنف جديد')}
            </button>
          </div>
        </div>
        {items.length === 0 ? <Empty text="لا أصناف في المخزن" /> : (
          <div className="list">
            {items.map((i) => (
              <div key={i._id} className="list-item">
                <div>
                  <div className="main-txt">{i.name} {i.low && <span className="chip bad">{t('تحت الحد')}</span>}</div>
                  <div className="sub">{CATEGORIES[i.category] || 'أخرى'} · {num1(i.quantity)} {i.unit} · حد التنبيه {num1(i.minQuantity)} {i.unit}</div>
                  {i.supplier && <div className="sub">المورد: {i.supplier}</div>}
                </div>
                <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <div className="amount">{money(i.value)}</div>
                  {canEdit && <button className="iconbtn" title="حذف" onClick={() => removeItem(i._id)}><Icon name="trash" size={14} /></button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card pad0">
        <div className="cardhead" style={{ padding: '12px 14px 0' }}><h2>{t('حركة المخزن')}</h2><small>{t('دخول وخروج بالتاريخ واسم المهندس')}</small></div>
        {!moves.data ? <Spinner /> : (moves.data.items || []).length === 0 ? <Empty text="لا حركات" /> : (
          <div className="list">
            {moves.data.items.map((m) => (
              <div key={m._id} className="list-item">
                <div>
                  <div className="main-txt">{m.item?.name || 'صنف محذوف'} <span className={'chip ' + (m.type === 'in' ? 'main' : 'warn')}>{m.type === 'in' ? 'دخول' : 'خروج'}</span></div>
                  <div className="sub">{num1(m.quantity)} {m.item?.unit || ''} · {m.reason || '—'}</div>
                  <div className="sub">{fmtDate(m.date)} · {m.engineer?.name || '—'}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!itemForm} title="صنف جديد" onClose={() => setItemForm(null)}
        footer={<><button className="btn btn-main" onClick={saveItem} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button><button className="btn" onClick={() => setItemForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {itemForm && (
          <>
            <div className="field"><label>{t('اسم الصنف *')}</label><input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} /></div>
            <div className="formgrid">
              <div className="field"><label>{t('التصنيف')}</label>
                <select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}>
                  {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field"><label>{t('الوحدة')}</label>
                <select value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}>
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div className="field"><label>{t('الكمية الحالية')}</label><input type="number" value={itemForm.quantity} onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })} /></div>
              <div className="field"><label>{t('حد التنبيه')}</label><input type="number" value={itemForm.minQuantity} onChange={(e) => setItemForm({ ...itemForm, minQuantity: e.target.value })} /></div>
              <div className="field"><label>{t('سعر الوحدة (ج.م)')}</label><input type="number" value={itemForm.unitPrice} onChange={(e) => setItemForm({ ...itemForm, unitPrice: e.target.value })} /></div>
              <div className="field"><label>{t('المورد')}</label><input value={itemForm.supplier} onChange={(e) => setItemForm({ ...itemForm, supplier: e.target.value })} /></div>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!moveForm} title="حركة مخزون" onClose={() => setMoveForm(null)}
        footer={<><button className="btn btn-main" onClick={saveMove} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button><button className="btn" onClick={() => setMoveForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {moveForm && (
          <>
            <div className="field"><label>{t('الصنف')}</label>
              <select value={moveForm.itemId} onChange={(e) => setMoveForm({ ...moveForm, itemId: e.target.value })}>
                {items.map((i) => <option key={i._id} value={i._id}>{i.name} — رصيد {num1(i.quantity)} {i.unit}</option>)}
              </select>
            </div>
            <div className="formgrid">
              <div className="field"><label>{t('نوع الحركة')}</label>
                <select value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value })}>
                  <option value="out">{t('خروج (صرف)')}</option>
                  <option value="in">{t('دخول (إضافة)')}</option>
                </select>
              </div>
              <div className="field"><label>{t('الكمية')}</label><input type="number" value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} /></div>
              <div className="field"><label>{t('التاريخ')}</label><input type="date" value={moveForm.date} onChange={(e) => setMoveForm({ ...moveForm, date: e.target.value })} /></div>
              <div className="field"><label>{t('السبب')}</label><input value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} placeholder="تسميد، رش، صيانة…" /></div>
            </div>
            <PhotoPicker files={movePhotos} setFiles={setMovePhotos} label="صور الحركة (اختياري)" />
          </>
        )}
      </Modal>
    </div>
  );
}

/* ================= المشتريات ================= */
export function PurchasesTab({ farmId, canEdit, onChanged }) {
  const { t } = useI18n();
  const { data, err, reload } = useLoad('/farms/' + farmId + '/purchases', [farmId]);
  const inv = useLoad('/farms/' + farmId + '/inventory', [farmId]);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  const items = inv.data?.items || [];
  const total = form ? (form.items || []).reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0) : 0;

  const save = async () => {
    setBusy(true); setFormErr('');
    try {
      const sum = (form.items || []).reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0);
      if (sum > 0) {
        const { matches } = await api('/farms/' + farmId + '/duplicate-check?amount=' + sum + '&date=' + (form.date || ''));
        const other = (matches || []).filter((m) => m.kind !== 'purchase');
        if (other.length) {
          const line = other.map((m) => '• ' + m.label + ' — ' + money(m.amount) + ' — ' + fmtDate(m.date)).join('\n');
          if (!confirm('فيه سجل تاني بنفس المبلغ تقريباً في آخر ٧ أيام:\n' + line + '\n\nلو ده نفس التكلفة، هتتحسب مرتين في الرصيد التشغيلي. متأكد إنك عايز تضيف الفاتورة كمان؟')) {
            setBusy(false);
            return;
          }
        }
      }
      await api('/farms/' + farmId + '/purchases', { method: 'POST', body: form });
      setForm(null); reload(); inv.reload(); onChanged && onChanged();
    } catch (e) { setFormErr(e.message); } finally { setBusy(false); }
  };
  const remove = async (id) => {
    if (!confirm('حذف الفاتورة وإرجاع الكميات من المخزن؟')) return;
    try { await api('/purchases/' + id, { method: 'DELETE' }); reload(); inv.reload(); } catch (e) { alert(e.message); }
  };

  return (
    <div className="stack">
      <div className="spread">
        <h2>{t('فواتير الشراء')}</h2>
        <button className="btn btn-main" onClick={() => { setFormErr(''); setForm({ supplierName: '', invoiceNo: '', date: today(), paid: false, notes: '', items: [{ itemId: '', name: '', unit: 'كجم', quantity: '', unitPrice: '' }] }); }}>
          <Icon name="plus" size={16} /> {t('فاتورة شراء')}
        </button>
      </div>
      <div className="card pad0">
        {(data.items || []).length === 0 ? <Empty text="لا فواتير شراء" /> : (
          <div className="list">
            {data.items.map((p) => (
              <div key={p._id} className="list-item">
                <div>
                  <div className="main-txt">{p.supplierName} {p.paid ? <span className="chip main">{t('مدفوعة')}</span> : <span className="chip warn">{t('غير مدفوعة')}</span>}</div>
                  <div className="sub">{(p.items || []).map((l) => l.name + ' ' + num1(l.quantity) + ' ' + l.unit).join(' · ')}</div>
                  <div className="sub">{fmtDate(p.date)}{p.invoiceNo ? ' · ' + p.invoiceNo : ''}</div>
                </div>
                <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <div className="amount neg">{money(p.total)}</div>
                  {canEdit && <button className="iconbtn" title="حذف" onClick={() => remove(p._id)}><Icon name="trash" size={14} /></button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!form} title="فاتورة شراء جديدة" onClose={() => setForm(null)}
        footer={<><button className="btn btn-main" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ وإضافة للمخزن'}</button><button className="btn" onClick={() => setForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {form && (
          <>
            <div className="formgrid">
              <div className="field"><label>{t('المورد *')}</label><input value={form.supplierName} onChange={(e) => setForm({ ...form, supplierName: e.target.value })} /></div>
              <div className="field"><label>{t('رقم الفاتورة')}</label><input value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} /></div>
              <div className="field"><label>{t('التاريخ')}</label><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div className="field"><label>{t('الحالة')}</label>
                <select value={form.paid ? 'paid' : 'unpaid'} onChange={(e) => setForm({ ...form, paid: e.target.value === 'paid' })}>
                  <option value="unpaid">{t('غير مدفوعة')}</option>
                  <option value="paid">{t('مدفوعة')}</option>
                </select>
              </div>
            </div>
            <div className="spread" style={{ margin: '6px 0' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--soft)' }}>{t('بنود الفاتورة')}</label>
              <button type="button" className="btn btn-sm" onClick={() => setForm({ ...form, items: [...form.items, { itemId: '', name: '', unit: 'كجم', quantity: '', unitPrice: '' }] })}><Icon name="plus" size={14} /> {t('بند')}</button>
            </div>
            {form.items.map((l, i) => (
              <div key={i} className="card" style={{ padding: 10, marginBottom: 8 }}>
                <div className="field"><label>{t('الصنف')}</label>
                  <select value={l.itemId || ''} onChange={(e) => {
                    const id = e.target.value;
                    const chosen = items.find((x) => x._id === id);
                    const next = form.items.map((x, idx) => idx === i ? { ...x, itemId: id, name: chosen ? chosen.name : x.name, unit: chosen ? chosen.unit : x.unit, unitPrice: chosen && !x.unitPrice ? chosen.unitPrice : x.unitPrice } : x);
                    setForm({ ...form, items: next });
                  }}>
                    <option value="">{t('— صنف جديد بالاسم —')}</option>
                    {items.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
                  </select>
                </div>
                <div className="formgrid">
                  <div className="field"><label>{t('الاسم')}</label><input value={l.name} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x) })} /></div>
                  <div className="field"><label>{t('الوحدة')}</label>
                    <select value={l.unit} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, unit: e.target.value } : x) })}>
                      {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                  <div className="field"><label>{t('الكمية')}</label><input type="number" value={l.quantity} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, quantity: e.target.value } : x) })} /></div>
                  <div className="field"><label>{t('سعر الوحدة')}</label><input type="number" value={l.unitPrice} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, unitPrice: e.target.value } : x) })} /></div>
                </div>
              </div>
            ))}
            <div className="spread"><span className="hint">{t('الإجمالي')}</span><b>{money(total)}</b></div>
          </>
        )}
      </Modal>
    </div>
  );
}

/* ================= الرواتب ================= */
export function PayrollTab({ farmId, canEdit }) {
  const { t } = useI18n();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const payroll = useLoad('/farms/' + farmId + '/payroll?month=' + month, [farmId, month]);
  const workers = useLoad('/farms/' + farmId + '/workers', [farmId]);
  const [workerForm, setWorkerForm] = useState(null);
  const [adjForm, setAdjForm] = useState(null);
  const [attForm, setAttForm] = useState(null);
  const [slip, setSlip] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const slipRef = useRef(null);

  if (payroll.err) return <ErrorBox text={payroll.err} />;
  if (!payroll.data) return <Spinner />;

  const rows = payroll.data.rows || [];
  const totalNet = payroll.data.total || 0;
  const totalDays = rows.reduce((a, r) => a + r.days, 0);

  const refresh = () => { payroll.reload(); workers.reload(); };
  const post = async (path, body, close) => {
    setBusy(true); setFormErr('');
    try { await api('/farms/' + farmId + '/' + path, { method: 'POST', body }); close(); refresh(); }
    catch (e) { setFormErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="stack">
      <div className="spread">
        <h2>{t('الرواتب')}</h2>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ maxWidth: 170, fontFamily: 'inherit', padding: '8px 10px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)' }} />
      </div>

      <div className="grid stats">
        <div className="stat"><div className="k">{t('عمال')}</div><div className="v">{num(rows.length)}</div></div>
        <div className="stat"><div className="k">{t('أيام حضور')}</div><div className="v">{num1(totalDays)}</div></div>
        <div className="stat"><div className="k">{t('إجمالي المستحق')}</div><div className="v sm">{money(totalNet)}</div></div>
        <div className="stat"><div className="k">{t('الشهر')}</div><div className="v sm">{month}</div></div>
      </div>

      <div className="card pad0">
        <div className="spread" style={{ padding: '12px 14px' }}>
          <h2>{t('المستحق لكل عامل')}</h2>
          <div className="row">
            <button className="btn btn-sm" onClick={() => { setFormErr(''); setAttForm({ workerId: rows[0]?.worker.id || '', date: today(), status: 'present' }); }} disabled={rows.length === 0}>{t('تسجيل حضور')}</button>
            <button className="btn btn-sm" onClick={() => { setFormErr(''); setAdjForm({ workerId: rows[0]?.worker.id || '', type: 'advance', amount: '', note: '' }); }} disabled={rows.length === 0}>{t('سلفة / خصم')}</button>
            <button className="btn btn-main btn-sm" onClick={() => { setFormErr(''); setWorkerForm({ name: '', role: 'عامل', phone: '', wageType: 'daily', wageAmount: '' }); }}>
              <Icon name="plus" size={15} /> {t('عامل جديد')}
            </button>
          </div>
        </div>
        {rows.length === 0 ? <Empty text="لا عمال مسجلين" /> : (
          <div className="list">
            {rows.map((r) => (
              <div key={r.worker.id} className="list-item">
                <div>
                  <div className="main-txt">{r.worker.name}</div>
                  <div className="sub">{r.worker.role} · {r.worker.wageType === 'daily' ? 'يومية ' + money(r.worker.wageAmount) : 'شهري ' + money(r.worker.wageAmount)}</div>
                  <div className="sub">{num1(r.days)} يوم · أساسي {money(r.base)}{r.bonus ? ' · مكافأة ' + money(r.bonus) : ''}{r.advances ? ' · سلف ' + money(r.advances) : ''}{r.deductions ? ' · خصم ' + money(r.deductions) : ''}</div>
                </div>
                <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <div className="amount pos">{money(r.net)}</div>
                  <button className="btn btn-sm" onClick={() => setSlip(r)}>{t('كشف راتب')}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!workerForm} title="عامل جديد" onClose={() => setWorkerForm(null)}
        footer={<><button className="btn btn-main" onClick={() => post('workers', workerForm, () => setWorkerForm(null))} disabled={busy}>{t('حفظ')}</button><button className="btn" onClick={() => setWorkerForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {workerForm && (
          <>
            <div className="field"><label>{t('الاسم *')}</label><input value={workerForm.name} onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })} /></div>
            <div className="formgrid">
              <div className="field"><label>{t('الوظيفة')}</label><input value={workerForm.role} onChange={(e) => setWorkerForm({ ...workerForm, role: e.target.value })} /></div>
              <div className="field"><label>{t('التليفون')}</label><input value={workerForm.phone} onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })} /></div>
              <div className="field"><label>{t('نوع الأجر')}</label>
                <select value={workerForm.wageType} onChange={(e) => setWorkerForm({ ...workerForm, wageType: e.target.value })}>
                  <option value="daily">{t('يومي')}</option>
                  <option value="monthly">{t('شهري')}</option>
                </select>
              </div>
              <div className="field"><label>{t('قيمة الأجر (ج.م)')}</label><input type="number" value={workerForm.wageAmount} onChange={(e) => setWorkerForm({ ...workerForm, wageAmount: e.target.value })} /></div>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!attForm} title="تسجيل حضور" onClose={() => setAttForm(null)}
        footer={<><button className="btn btn-main" onClick={() => post('attendance', { ...attForm, month }, () => setAttForm(null))} disabled={busy}>{t('حفظ')}</button><button className="btn" onClick={() => setAttForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {attForm && (
          <>
            <div className="field"><label>{t('العامل')}</label>
              <select value={attForm.workerId} onChange={(e) => setAttForm({ ...attForm, workerId: e.target.value })}>
                {rows.map((r) => <option key={r.worker.id} value={r.worker.id}>{r.worker.name}</option>)}
              </select>
            </div>
            <div className="formgrid">
              <div className="field"><label>{t('التاريخ')}</label><input type="date" value={attForm.date} onChange={(e) => setAttForm({ ...attForm, date: e.target.value })} /></div>
              <div className="field"><label>{t('الحالة')}</label>
                <select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value })}>
                  {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!adjForm} title="سلفة / خصم / مكافأة" onClose={() => setAdjForm(null)}
        footer={<><button className="btn btn-main" onClick={() => post('adjustments', { ...adjForm, month }, () => setAdjForm(null))} disabled={busy}>{t('حفظ')}</button><button className="btn" onClick={() => setAdjForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {adjForm && (
          <>
            <div className="field"><label>{t('العامل')}</label>
              <select value={adjForm.workerId} onChange={(e) => setAdjForm({ ...adjForm, workerId: e.target.value })}>
                {rows.map((r) => <option key={r.worker.id} value={r.worker.id}>{r.worker.name}</option>)}
              </select>
            </div>
            <div className="formgrid">
              <div className="field"><label>{t('النوع')}</label>
                <select value={adjForm.type} onChange={(e) => setAdjForm({ ...adjForm, type: e.target.value })}>
                  {Object.entries(ADJ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field"><label>{t('المبلغ (ج.م)')}</label><input type="number" value={adjForm.amount} onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('ملاحظة')}</label><input value={adjForm.note} onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })} /></div>
          </>
        )}
      </Modal>

      <Modal open={!!slip} title="كشف راتب" onClose={() => setSlip(null)}
        footer={<><PdfButton targetRef={slipRef} filename={'كشف-راتب-' + (slip?.worker.name || '') + '-' + month + '.pdf'} /><button className="btn" onClick={() => setSlip(null)}>{t('إغلاق')}</button></>}>
        {slip && (
          <div className="report printdoc" ref={slipRef} style={{ border: 0, padding: 0 }}>
            <div className="rhead">
              <div><h1>{t('كشف راتب')}</h1><small>شهر {month}</small></div>
              <div style={{ textAlign: 'left' }}><div style={{ fontWeight: 800, color: 'var(--main)' }}>AgriCore</div><small>Farm Management</small></div>
            </div>
            <dl className="kv">
              <dt>{t('العامل')}</dt><dd>{slip.worker.name}</dd>
              <dt>{t('الوظيفة')}</dt><dd>{slip.worker.role}</dd>
              <dt>{t('نوع الأجر')}</dt><dd>{slip.worker.wageType === 'daily' ? 'يومي' : 'شهري'} — {money(slip.worker.wageAmount)}</dd>
              <dt>{t('أيام الحضور')}</dt><dd>{num1(slip.days)}</dd>
            </dl>
            <div className="tablewrap" style={{ marginTop: 10 }}>
              <table>
                <tbody>
                  <tr><th>{t('الأجر الأساسي')}</th><td>{money(slip.base)}</td></tr>
                  <tr><th>{t('مكافآت')}</th><td>{money(slip.bonus)}</td></tr>
                  <tr><th>{t('سلف')}</th><td>{money(slip.advances)}</td></tr>
                  <tr><th>{t('خصومات')}</th><td>{money(slip.deductions)}</td></tr>
                  <tr><th>{t('الصافي المستحق')}</th><td><b>{money(slip.net)}</b></td></tr>
                </tbody>
              </table>
            </div>
            <div className="foot"><span>{t('AgriCore — كشف راتب')}</span><span>{t('توقيع الاستلام: ..............................')}</span></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ================= الفواتير ================= */
export function InvoicesTab({ farmId, canEdit, onChanged }) {
  const { t } = useI18n();
  const { data, err, reload } = useLoad('/farms/' + farmId + '/invoices', [farmId]);
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const docRef = useRef(null);

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  const total = form ? (form.items || []).reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0) : 0;

  const save = async () => {
    setBusy(true); setFormErr('');
    try {
      await api('/farms/' + farmId + '/invoices', { method: 'POST', body: form });
      setForm(null); reload(); onChanged && onChanged();
    } catch (e) { setFormErr(e.message); } finally { setBusy(false); }
  };
  const toggle = async (inv) => {
    try { await api('/invoices/' + inv._id, { method: 'PUT', body: { status: inv.status === 'paid' ? 'unpaid' : 'paid' } }); reload(); onChanged && onChanged(); } catch (e) { alert(e.message); }
  };

  return (
    <div className="stack">
      <div className="grid stats">
        <div className="stat"><div className="k">{t('مدفوع')}</div><div className="v sm good">{money(data.totals.paid)}</div></div>
        <div className="stat"><div className="k">{t('غير مدفوع')}</div><div className="v sm bad">{money(data.totals.unpaid)}</div></div>
        <div className="stat"><div className="k">{t('عدد الفواتير')}</div><div className="v">{num((data.items || []).length)}</div></div>
      </div>

      <div className="spread">
        <h2>{t('فواتير البيع')}</h2>
        <button className="btn btn-main" onClick={() => { setFormErr(''); setForm({ customerName: '', customerPhone: '', invoiceNo: '', date: today(), status: 'unpaid', notes: '', items: [{ crop: '', quantity: '', unit: 'طن', unitPrice: '' }] }); }}>
          <Icon name="plus" size={16} /> {t('فاتورة جديدة')}
        </button>
      </div>

      <div className="card pad0">
        {(data.items || []).length === 0 ? <Empty text="لا فواتير" /> : (
          <div className="list">
            {data.items.map((inv) => (
              <div key={inv._id} className="list-item">
                <div>
                  <div className="main-txt">{inv.customerName} <span className={'chip ' + (inv.status === 'paid' ? 'main' : 'warn')}>{inv.status === 'paid' ? 'مدفوعة' : 'غير مدفوعة'}</span></div>
                  <div className="sub">{(inv.items || []).map((l) => l.crop + ' ' + num1(l.quantity) + ' ' + l.unit).join(' · ')}</div>
                  <div className="sub">{inv.invoiceNo} · {fmtDate(inv.date)}</div>
                </div>
                <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <div className="amount pos">{money(inv.total)}</div>
                  <div className="row">
                    <button className="btn btn-sm" onClick={() => setView(inv)}>PDF</button>
                    <button className="btn btn-sm" onClick={() => toggle(inv)}>{inv.status === 'paid' ? 'إرجاع لغير مدفوعة' : 'تحديد كمدفوعة'}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!form} title="فاتورة بيع" onClose={() => setForm(null)}
        footer={<><button className="btn btn-main" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button><button className="btn" onClick={() => setForm(null)}>{t('إلغاء')}</button></>}>
        {formErr && <div className="err">{formErr}</div>}
        {form && (
          <>
            <div className="formgrid">
              <div className="field"><label>{t('العميل *')}</label><input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></div>
              <div className="field"><label>{t('تليفون العميل')}</label><input value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} /></div>
              <div className="field"><label>{t('رقم الفاتورة')}</label><input value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} placeholder="تلقائي" /></div>
              <div className="field"><label>{t('التاريخ')}</label><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div className="field"><label>{t('الحالة')}</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="unpaid">{t('غير مدفوعة')}</option>
                  <option value="paid">{t('مدفوعة')}</option>
                </select>
              </div>
            </div>
            <div className="spread" style={{ margin: '6px 0' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--soft)' }}>{t('البنود')}</label>
              <button type="button" className="btn btn-sm" onClick={() => setForm({ ...form, items: [...form.items, { crop: '', quantity: '', unit: 'طن', unitPrice: '' }] })}><Icon name="plus" size={14} /> {t('بند')}</button>
            </div>
            {form.items.map((l, i) => (
              <div key={i} className="formgrid">
                <div className="field"><label>{t('المحصول')}</label><input value={l.crop} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, crop: e.target.value } : x) })} /></div>
                <div className="field"><label>{t('الوحدة')}</label>
                  <select value={l.unit} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, unit: e.target.value } : x) })}>
                    {['طن', 'كجم', 'شيكارة', 'قنطار'].map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="field"><label>{t('الكمية')}</label><input type="number" value={l.quantity} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, quantity: e.target.value } : x) })} /></div>
                <div className="field"><label>{t('سعر الوحدة')}</label><input type="number" value={l.unitPrice} onChange={(e) => setForm({ ...form, items: form.items.map((x, idx) => idx === i ? { ...x, unitPrice: e.target.value } : x) })} /></div>
              </div>
            ))}
            <div className="spread"><span className="hint">{t('الإجمالي')}</span><b>{money(total)}</b></div>
          </>
        )}
      </Modal>

      <Modal open={!!view} title={'فاتورة ' + (view?.invoiceNo || '')} onClose={() => setView(null)}
        footer={<><PdfButton targetRef={docRef} filename={'فاتورة-' + (view?.invoiceNo || '') + '.pdf'} /><button className="btn" onClick={() => setView(null)}>{t('إغلاق')}</button></>}>
        {view && (
          <div className="report printdoc" ref={docRef} style={{ border: 0, padding: 0 }}>
            <div className="rhead">
              <div><h1>{t('فاتورة بيع')}</h1><small>رقم {view.invoiceNo} · {fmtDate(view.date)}</small></div>
              <div style={{ textAlign: 'left' }}><div style={{ fontWeight: 800, color: 'var(--main)' }}>AgriCore</div><small>Farm Management</small></div>
            </div>
            <dl className="kv">
              <dt>{t('العميل')}</dt><dd>{view.customerName}</dd>
              {view.customerPhone && <><dt>{t('التليفون')}</dt><dd>{view.customerPhone}</dd></>}
              <dt>{t('الحالة')}</dt><dd>{view.status === 'paid' ? 'مدفوعة' : 'غير مدفوعة'}</dd>
            </dl>
            <div className="tablewrap" style={{ marginTop: 10 }}>
              <table>
                <thead><tr><th>{t('المحصول')}</th><th>{t('الكمية')}</th><th>{t('سعر الوحدة')}</th><th>{t('الإجمالي')}</th></tr></thead>
                <tbody>
                  {(view.items || []).map((l, i) => (
                    <tr key={i}><td>{l.crop}</td><td>{num1(l.quantity)} {l.unit}</td><td>{money(l.unitPrice)}</td><td>{money(Number(l.quantity) * Number(l.unitPrice))}</td></tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan="3">{t('الإجمالي')}</td><td>{money(view.total)}</td></tr></tfoot>
              </table>
            </div>
            <div className="foot"><span>{t('AgriCore — فاتورة بيع')}</span><span>{t('التوقيع: ..............................')}</span></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
