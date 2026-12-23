import { I18nManager, Platform } from 'react-native';

export function atlasUsesHebrew(locale: string) { return /^(he|iw)(?:[-_]|$)/i.test(locale); }

function preferredLocale(): string {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.language) return navigator.language;
  try { return Intl.DateTimeFormat().resolvedOptions().locale; } catch { return 'en'; }
}
const locale = preferredLocale();

// Do not confuse interface language with direction: Arabic systems use RTL,
// but our published fallback language is English, not a fabricated translation.
export const interfaceLanguage = atlasUsesHebrew(locale) ? 'he' : 'en';
export const atlasCopy = (en: string, he: string, hebrew = interfaceLanguage === 'he') => hebrew ? he : en;
export function localeIsRTL(tag: string) {
  try {
    const script = new Intl.Locale(tag.replace(/_/g, '-')).maximize().script;
    if (script) return /^(Arab|Hebr|Syrc|Thaa|Nkoo|Adlm|Rohg|Samr|Mand)$/.test(script);
  } catch { /* Older engines may not support subtags. */ }
  return /^(ar|fa|he|iw|ur|ps|yi|dv|ug|sd|ckb)(?:[-_]|$)/i.test(tag);
}
const webRTL = localeIsRTL(locale);
export const interfaceIsRTL = () => Platform.OS === 'web' ? webRTL : I18nManager.isRTL;
export const interfaceDirection = () => interfaceIsRTL() ? 'rtl' as const : 'ltr' as const;
export const backChevron = () => interfaceIsRTL() ? '\u200e›' : '\u200e‹';
export const forwardChevron = () => interfaceIsRTL() ? '\u200e‹' : '\u200e›';

// RNW needs an explicit dir prop to localize logical style properties (e.g.
// borderStartWidth); document.dir alone cannot update its React locale context.
export function webDirectionProps(direction = interfaceDirection()) {
  return Platform.OS === 'web' ? {dir: direction} : {};
}
export function syncDocumentLocale() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.documentElement.lang = interfaceLanguage;
  document.documentElement.dir = interfaceDirection();
}
