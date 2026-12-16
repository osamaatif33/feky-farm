import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Empty, ErrorBox, Icon, Modal, Spinner } from '../components/ui.jsx';
import { useI18n } from '../i18n.jsx';

export default function Team() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', title: 'مهندس زراعي', specialty: '' });
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [assignFarm, setAssignFarm] = useState('');
  const [assignEng, setAssignEng] = useState('');

  const load = () => api('/team/engineers').then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function addEngineer() {
    setBusy(true); setFormErr('');
    try {
      await api('/team/engineers', { method: 'POST', body: form });
      setShowAdd(false);
      setForm({ name: '', email: '', password: '', phone: '', title: 'مهندس زراعي', specialty: '' });
      load();
    } catch (e) { setFormErr(e.message); } finally { setBusy(false); }
  }

  async function assign() {
    if (!assignFarm || !assignEng) return;
    try {
      await api('/farms/' + assignFarm + '/engineers', { method: 'POST', body: { engineerId: assignEng } });
      setAssignEng(''); setAssignFarm('');
      load();
    } catch (e) { alert(e.message); }
  }

  async function unassign(farmId, engId) {
    try {
      await api('/farms/' + farmId + '/engineers/' + engId, { method: 'DELETE' });
      load();
    } catch (e) { alert(e.message); }
  }

  if (err) return <ErrorBox text={err} />;
  if (!data) return <Spinner />;

  return (
    <div className="stack">
      <div className="spread">
        <h2>{t('الفريق والمهندسون')}</h2>
        <button className="btn btn-main" onClick={() => setShowAdd(true)}><Icon name="plus" size={16} /> {t('مهندس جديد')}</button>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 8 }}>{t('إسناد مهندس لمزرعة')}</h2>
        <div className="formgrid">
          <div className="field">
            <label>{t('المزرعة')}</label>
            <select value={assignFarm} onChange={(e) => setAssignFarm(e.target.value)}>
              <option value="">{t('— اختر مزرعة —')}</option>
              {data.farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>{t('المهندس')}</label>
            <select value={assignEng} onChange={(e) => setAssignEng(e.target.value)}>
              <option value="">{t('— اختر مهندساً —')}</option>
              {data.engineers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
        </div>
        <button className="btn btn-main" onClick={assign} disabled={!assignFarm || !assignEng}>{t('إسناد')}</button>
        <p className="hint" style={{ marginTop: 8 }}>{t('المهندس يرى فقط المزارع المسندة إليه، وكل ما يسجله يظهر في سجل المزرعة.')}</p>
      </div>

      <div className="section-title">{t('المهندسون')}</div>
      {data.engineers.length === 0 ? <div className="card"><Empty text="لا مهندسين" /></div> : (
        <div className="grid two">
          {data.engineers.map((e) => (
            <div key={e.id} className="card">
              <div className="row">
                <div className="avatar">{e.name.slice(0, 1)}</div>
                <div style={{ flex: 1 }}>
                  <h3>{e.name}</h3>
                  <small>{[e.title, e.specialty, e.phone].filter(Boolean).join(' · ')}</small>
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="hint">{t('المزارع المسندة')}</div>
                {(e.farms || []).length === 0 ? <div className="sub" style={{ fontSize: 12 }}>{t('لا مزارع')}</div> : (
                  <div className="row" style={{ marginTop: 6 }}>
                    {e.farms.map((f) => (
                      <span key={f.id} className="chip">
                        {f.name}
                        <button className="iconbtn" style={{ width: 20, height: 20, border: 0, background: 'transparent' }}
                          title="إزالة الإسناد" onClick={() => unassign(f.id, e.id)}>
                          <Icon name="close" size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <a className="btn btn-sm" href={'/reports/engineer/' + e.id}>{t('تقرير شغله')}</a>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="section-title">{t('كل المزارع')}</div>
      <div className="card pad0">
        <div className="list">
          {data.farms.map((f) => (
            <div key={f.id} className="list-item">
              <div>
                <div className="main-txt">{f.name}</div>
                <div className="sub">
                  {(f.engineers || []).length === 0 ? 'لا مهندس مسند' : (f.engineers || []).map((id) => (data.engineers.find((e) => e.id === id) || {}).name).filter(Boolean).join('، ')}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={showAdd} title="مهندس جديد" onClose={() => setShowAdd(false)}
        footer={<>
          <button className="btn btn-main" onClick={addEngineer} disabled={busy}>{busy ? 'جاري الحفظ…' : 'إضافة'}</button>
          <button className="btn" onClick={() => setShowAdd(false)}>{t('إلغاء')}</button>
        </>}>
        {formErr && <div className="err">{formErr}</div>}
        <div className="field"><label>{t('الاسم *')}</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div className="field"><label>{t('البريد الإلكتروني *')}</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="field"><label>{t('كلمة المرور * (٦ أحرف على الأقل)')}</label><input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <div className="field"><label>{t('التليفون')}</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div className="field"><label>{t('المسمى')}</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
        <div className="field"><label>{t('التخصص')}</label><input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} /></div>
      </Modal>
    </div>
  );
}
