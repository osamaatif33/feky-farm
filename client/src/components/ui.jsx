import React, { useEffect, useRef, useState } from 'react';
import { tr } from '../lib.js';

const PATHS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  leaf: 'M20 4c0 9-5 13-11 13a5 5 0 0 1-5-5C4 6 11 4 20 4zm-13 9c3-4 6-6 9-7',
  chart: 'M4 20V10m5 10V4m5 16v-7m5 7V8',
  users: 'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7m11 9v-1a4 4 0 0 0-3-3.87M16.5 4.13A4 4 0 0 1 16.5 11',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  plus: 'M12 5v14M5 12h14',
  back: 'M9 6l6 6-6 6',
  logout: 'M15 17l5-5-5-5M20 12H9M12 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6',
  download: 'M12 3v12m0 0 4-4m-4 4-4-4M4 21h16',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 14h8l1-14',
  edit: 'M4 20h4l10-10-4-4L4 16z',
  close: 'M6 6l12 12M18 6 6 18',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  money: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  box: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  calendar: 'M4 6h16v15H4zM8 3v4m8-4v4M4 11h16',
  spark: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  chat: 'M21 12a8 8 0 0 1-8 8H8l-5 3 1.5-5.2A8 8 0 1 1 21 12z'
};

export function Icon({ name, size = 20, stroke = 1.9, className = '' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] || PATHS.leaf} />
    </svg>
  );
}

export function Logo({ size = 42 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 4c0 9-5 13-11 13a5 5 0 0 1-5-5C4 6 11 4 20 4z" />
      <path d="M7 13c3-4 6-6 9-7" />
    </svg>
  );
}

export function Spinner({ label = 'جاري التحميل…' }) {
  return <div className="loading"><span className="spinner" /> <div style={{ marginTop: 8 }}>{label}</div></div>;
}

export function Empty({ text = 'لا توجد بيانات بعد' }) {
  return <div className="empty">{text}</div>;
}

export function ErrorBox({ text }) {
  if (!text) return null;
  return <div className="err">{text}</div>;
}

export function Stat({ label, value, tone = '', small = false }) {
  return (
    <div className="stat">
      <div className="k">{label}</div>
      <div className={'v ' + tone + (small ? ' sm' : '')}>{value}</div>
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="iconbtn" onClick={onClose} aria-label="إغلاق"><Icon name="close" size={16} /></button>
        </div>
        {children}
        {footer && <div className="modal-actions">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ field, value, onChange }) {
  const common = {
    id: field.name,
    name: field.name,
    value: value ?? '',
    onChange: (e) => onChange(field.name, e.target.value),
    required: !!field.required
  };
  return (
    <div className={'field' + (field.full ? ' full' : '')}>
      <label htmlFor={field.name}>{tr(field.label)}{field.required ? ' *' : ''}</label>
      {field.type === 'textarea' ? (
        <textarea {...common} />
      ) : field.type === 'select' ? (
        <select {...common}>
          {(field.options || []).map((o) => (
            <option key={o} value={o}>{tr((field.labels && field.labels[o]) || o)}</option>
          ))}
        </select>
      ) : (
        <input {...common} type={field.type || 'text'} step={field.step} />
      )}
    </div>
  );
}

export function FormFields({ fields, values, onChange }) {
  return (
    <div className="formgrid">
      {fields.map((f) => <Field key={f.name} field={f} value={values[f.name]} onChange={onChange} />)}
    </div>
  );
}

export function PdfButton({ targetRef, filename, label = 'تحميل PDF' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function run() {
    setBusy(true); setErr('');
    try {
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');
      const node = targetRef.current;
      if (!node) throw new Error('لا يوجد تقرير');
      const tall = node.scrollHeight > 4200;
      const canvas = await html2canvas(node, {
        scale: tall ? 1.3 : 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        windowWidth: Math.max(node.scrollWidth, 720)
      });
      const pdf = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pageW) / canvas.width;
      const img = canvas.toDataURL('image/jpeg', 0.92);
      let y = 0;
      pdf.addImage(img, 'JPEG', 0, 0, pageW, imgH);
      let left = imgH - pageH;
      while (left > 0) {
        y -= pageH;
        pdf.addPage();
        pdf.addImage(img, 'JPEG', 0, y, pageW, imgH);
        left -= pageH;
      }
      pdf.save(filename);
    } catch (e) {
      setErr(e.message || 'فشل إنشاء ملف PDF');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="btn btn-main noprint" onClick={run} disabled={busy}>
        <Icon name="download" size={16} /> {busy ? 'جاري التحضير…' : label}
      </button>
      {err && <span className="chip bad">{err}</span>}
    </>
  );
}
