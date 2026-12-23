export type Language = 'he' | 'en';

export function preferenceFile() {
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.document, 'interface-language.txt');
}

export function readLanguage(): Language {
  try {
    const file = preferenceFile();
    if (file.exists && file.textSync() === 'en') return 'en';
  } catch { /* Storage unavailable on startup. */ }
  return 'he';
}
