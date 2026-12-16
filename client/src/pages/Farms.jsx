import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, FormFields, Icon, Modal, Spinner } from '../components/ui.jsx';
import { money, num1, fmtDate, CROP_STATUS } from '../lib.js';
import { useI18n } from '../i18n.jsx';

const FARM_FIELDS = [
  { name: 'name', label: 'اسم المزرعة', type: 'text', required: true },
  { name: 'governorate', label: 'المحافظة', type: 'text' },
  { name: 'areaFeddan', label: 'المساحة (فدان)', type: 'number', step: '0.5' },
  { name: 'soilType', label: 'نوع التربة', type: 'select', options: ['طينية', 'رملية', 'طميية', 'جيرية', 'صفراء'] },
  { name: 'waterSource', label: 'مصدر الري', type: 'select', options: ['ري بالغمر', 'ري بالتنقيط', 'رشاشات محورية', 'ري بالغمر من الترعة', 'ري بالتنقيط من بئر'] },
  { name: 'establishedYear', label: 'سنة الإنشاء', type: 'number' },
  { name: 'produce', label: 'ما تنتجه المزرعة', type: 'text', full: true },
  { name: 'description', label: 'وصف المزرعة', type: 'textarea', full: true },
  { name: 'notes', label: 'ملاحظات', type: 'textarea', full: true }
];

export function CropsEditor({ crops, setCrops }) {
  const { t } = useI18n();
  const add = () => setCrops([...crops, { name: '', areaFeddan: '', plantingDate: '', expectedHarvestDate: '', status: 'growing' }]);
  const upd = (i, k, v) => setCrops(crops.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)));
  const del = (i) => setCrops(crops.filter((_, idx) => idx !== i));
  return (
    <div style={{ marginTop: 6 }}>
      <div className="spread" style={{ marginBottom: 6 }}>
        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--soft)' }}>{t('المحاصيل')}</label>
        <button type="button" className="btn btn-sm" onClick={add}><Icon name="plus" size={14} /> {t('محصول')}</button>
      </div>
      {crops.length === 0 && <div className="hint">{t('لا محاصيل مضافة')}</div>}
      {crops.map((c, i) => (
        <div key={i} className="card" style={{ padding: 10, marginBottom: 8 }}>
          <div className="formgrid">
            <div className="field"><label>{t('المحصول')}</label><input value={c.name || ''} onChange={(e) => upd(i, 'name', e.target.value)} /></div>
            <div className="field"><label>{t('المساحة (فدان)')}</label><input type="number" step="0.5" value={c.areaFeddan || ''} onChange={(e) => upd(i, 'areaFeddan', e.target.value)} /></div>
            <div className="field"><label>{t('تاريخ الزراعة')}</label><input type="date" value={(c.plantingDate || '').slice(0, 10)} onChange={(e) => upd(i, 'plantingDate', e.target.value)} /></div>
            <div className="field"><label>{t('حصاد متوقع')}</label><input type="date" value={(c.expectedHarvestDate || '').slice(0, 10)} onChange={(e) => upd(i, 'expectedHarvestDate', e.target.value)} /></div>
            <div className="field"><label>{t('الحالة')}</label>
              <select value={c.status || 'growing'} onChange={(e) => upd(i, 'status', e.target.value)}>
                {Object.entries(CROP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => del(i)}><Icon name="trash" size={14} /> {t('حذف')}</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function FarmForm({ open, onClose, onSaved, initial }) {
  const { t } = useI18n();
  const empty = { name: '', governorate: '', areaFeddan: '', soilType: 'طينية', waterSource: 'ري بالغمر', establishedYear: '', produce: '', description: '', notes: '' };
  const [values, setValues] = useState(empty);
  const [crops, setCrops] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErr('');
    if (initial) {
      setValues({ ...empty, ...initial, crops: undefined });
      setCrops((initial.crops || []).map((c) => ({ ...c, plantingDate: (c.plantingDate || '').slice(0, 10), expectedHarvestDate: (c.expectedHarvestDate || '').slice(0, 10) })));
    } else {
      setValues(empty);
      setCrops([]);
    }
  }, [open, initial]);

  const change = (k, v) => setValues((s) => ({ ...s, [k]: v }));

  async function save() {
    setBusy(true); setErr('');
    try {
      const body = { ...values, crops: crops.filter((c) => c.name).map((c) => ({ ...c, areaFeddan: Number(c.areaFeddan) || 0 })) };
      if (initial?.id) await api('/farms/' + initial.id, { method: 'PUT', body });
      else await api('/farms', { method: 'POST', body });
      onSaved();
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={initial ? 'تعديل بيانات المزرعة' : 'مزرعة جديدة'} onClose={onClose}
      footer={<>
        <button className="btn btn-main" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button>
        <button className="btn" onClick={onClose}>{t('إلغاء')}</button>
      </>}>
      {err && <div className="err">{err}</div>}
      <FormFields fields={FARM_FIELDS} values={values} onChange={change} />
      <CropsEditor crops={crops} setCrops={setCrops} />
    </Modal>
  );
}

export default function Farms() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [showForm, setShowForm] = useState(false);

  const load = () => api('/farms').then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  return (
    <div className="stack">
      <div className="spread">
        <h2>{user.role === 'owner' ? 'المزارع' : 'المزارع المسندة إليّ'}</h2>
        {user.role === 'owner' && (
          <button className="btn btn-main" onClick={() => setShowForm(true)}><Icon name="plus" size={16} /> {t('مزرعة جديدة')}</button>
        )}
      </div>

      {data.farms.length === 0 ? <div className="card"><Empty text="لا توجد مزارع بعد" /></div> : (
        <div className="grid two">
          {data.farms.map((f) => (
            <div key={f._id} className="card">
              <div className="spread">
                <div>
                  <h3>{f.name}</h3>
                  <small>{[f.governorate, f.areaFeddan ? num1(f.areaFeddan) + ' فدان' : '', f.soilType].filter(Boolean).join(' · ')}</small>
                </div>
                <span className="chip main"><Icon name="leaf" size={12} /> {f.crops?.length || 0} محصول</span>
              </div>
              <div className="sub" style={{ marginTop: 6, color: 'var(--soft)', fontSize: 12.5 }}>{f.produce || '—'}</div>
              <div className="row" style={{ marginTop: 10 }}>
                <span className="chip">إيراد {money(f.stats.revenue)}</span>
                <span className="chip">مصروف {money(f.stats.expenses)}</span>
                <span className="chip">{f.stats.visits} زيارة</span>
              </div>
              {f.engineers?.length > 0 && <div className="sub" style={{ marginTop: 8, fontSize: 12 }}>المهندس: {f.engineers.map((e) => e.name).join('، ')}</div>}
              <div className="row" style={{ marginTop: 12 }}>
                <Link className="btn btn-soft btn-sm" to={'/farms/' + f._id}>{t('فتح المزرعة')}</Link>
                <Link className="btn btn-sm" to={'/reports/farm/' + f._id}>{t('تقرير')}</Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <FarmForm open={showForm} onClose={() => setShowForm(false)} onSaved={load} />
    </div>
  );
}
