import { focusManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

// Reuse the app's single native AppState listener (ApiQueryProvider).
const subscribeForeground = (notify: () => void) => focusManager.subscribe(notify);
const isForeground = () => focusManager.isFocused();

export function useMapSuspended(covered: boolean) {
  const foreground = useSyncExternalStore(subscribeForeground, isForeground, isForeground);
  return covered || !foreground;
}
