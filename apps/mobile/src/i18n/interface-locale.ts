import { useSyncExternalStore } from 'react';
import 'intl-pluralrules';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import he from './locales/he.json';

import { readLanguage, preferenceFile, type Language } from './storage';

export let interfaceLanguage = readLanguage();
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, he: { translation: he } },
  lng: interfaceLanguage,
  fallbackLng: 'he',
  initAsync: false,
  interpolation: { escapeValue: false },
});

export const message = i18n.t.bind(i18n);

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useLanguage = () => useSyncExternalStore(subscribe, () => interfaceLanguage);

export function setLanguage(language: Language) {
  if (language === interfaceLanguage) return;
  const file = preferenceFile();
  if (!file.exists) file.create();
  file.write(language);
  interfaceLanguage = language;
  void i18n.changeLanguage(language);
  listeners.forEach(listener => listener());
}

export function atlasUsesHebrew(locale: string) { return /^(he|iw)(?:[-_]|$)/i.test(locale); }

export const atlasCopy = (en: string, he: string, hebrew = interfaceLanguage === 'he') => hebrew ? he : en;
export function localeIsRTL(tag: string) {
  try {
    const script = new Intl.Locale(tag.replace(/_/g, '-')).maximize().script;
    if (script) return /^(Arab|Hebr|Syrc|Thaa|Nkoo|Adlm|Rohg|Samr|Mand)$/.test(script);
  } catch { /* Older engines may not support subtags. */ }
  return /^(ar|fa|he|iw|ur|ps|yi|dv|ug|sd|ckb)(?:[-_]|$)/i.test(tag);
}
export const interfaceIsRTL = () => interfaceLanguage === 'he';
export const interfaceDirection = () => interfaceIsRTL() ? 'rtl' as const : 'ltr' as const;
export const backChevron = () => interfaceIsRTL() ? '\u200e›' : '\u200e‹';
export const forwardChevron = () => interfaceIsRTL() ? '\u200e‹' : '\u200e›';
