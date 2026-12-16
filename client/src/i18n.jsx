import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken } from './api.js';
import { EN } from './i18n.dict.js';
import { setLibLang } from './lib.js';

const I18nContext = createContext(null);
const LS_LANG = 'agricore_lang';
const LS_THEME = 'agricore_theme';

export function applyDocument(lang, theme) {
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  root.dataset.theme = theme;
  root.dataset.lang = lang;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#111a0f' : '#0e7a3e');
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem(LS_LANG) || 'ar');
  const [theme, setThemeState] = useState(() => localStorage.getItem(LS_THEME) || 'light');

  // apply synchronously so components rendered in this pass see the right direction and language
  applyDocument(lang, theme);
  setLibLang(lang);

  useEffect(() => { applyDocument(lang, theme); setLibLang(lang); }, [lang, theme]);

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/prefs').then((d) => {
      const p = d.prefs || {};
      if (p.lang && p.lang !== lang) setLangState(p.lang);
      if (p.theme && p.theme !== theme) setThemeState(p.theme);
    }).catch(() => {});
  }, []);

  const save = useCallback((next) => {
    if (!getToken()) return;
    api('/auth/prefs', { method: 'PUT', body: next }).catch(() => {});
  }, []);

  const setLang = useCallback((next) => {
    localStorage.setItem(LS_LANG, next);
    setLangState(next);
    save({ lang: next, theme });
  }, [theme, save]);

  const setTheme = useCallback((next) => {
    localStorage.setItem(LS_THEME, next);
    setThemeState(next);
    save({ lang, theme: next });
  }, [lang, save]);

  const t = useCallback((ar, vars) => {
    let out = ar;
    if (lang === 'en') out = EN[ar] || ar;
    if (vars) {
      for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]));
    }
    return out;
  }, [lang]);

  const fmtNum = useCallback((n, opts) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return String(n ?? '');
    return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US', opts || { maximumFractionDigits: 2 }).format(num);
  }, [lang]);

  const fmtDate = useCallback((d, opts) => {
    if (!d) return '';
    const date = new Date(d);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', opts || { day: 'numeric', month: 'short', year: 'numeric' });
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, theme, setLang, setTheme, t, fmtNum, fmtDate, isAr: lang === 'ar' }}>
      {children}
    </I18nContext.Provider>
  );
}

export const useI18n = () => useContext(I18nContext);
