import { useSyncExternalStore } from 'react';
import { Appearance, AppState, Platform } from 'react-native';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

function preferenceFile() {
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.document, 'color-scheme.txt');
}

export function readColorSchemePreference(): ColorSchemePreference {
  try {
    const file = preferenceFile();
    if (!file.exists) return 'system';
    const value = file.textSync().trim();
    if (value === 'light' || value === 'dark' || value === 'system') return value;
  } catch { /* Storage unavailable on startup. */ }
  return 'system';
}

let currentPreference: ColorSchemePreference = readColorSchemePreference();

export function applyColorSchemePreference(preference: ColorSchemePreference = currentPreference) {
  Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useColorSchemePreference = () => useSyncExternalStore(subscribe, () => currentPreference);

function subscribeToAppearance(notify: () => void) {
  const appearance = Appearance.addChangeListener(notify);
  const lifecycle = Platform.OS === 'android' && AppState.addEventListener('change', state => {
    if (state !== 'active') return;
    // Android may recreate the activity while the JS runtime retains its cached scheme.
    applyColorSchemePreference();
    notify();
  });
  return () => {
    appearance.remove();
    if (lifecycle) lifecycle.remove();
  };
}

export function useResolvedColorScheme() {
  const preference = useColorSchemePreference();
  const nativeScheme = useSyncExternalStore(subscribeToAppearance, Appearance.getColorScheme, Appearance.getColorScheme);
  return preference === 'system' ? nativeScheme ?? 'light' : preference;
}

export function setColorSchemePreference(preference: ColorSchemePreference) {
  if (preference === currentPreference) return;
  const file = preferenceFile();
  if (!file.exists) file.create();
  file.write(preference);
  currentPreference = preference;
  applyColorSchemePreference(preference);
  listeners.forEach(listener => listener());
}
