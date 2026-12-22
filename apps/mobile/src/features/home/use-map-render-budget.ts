import { focusManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

// Reuse the app's single native AppState listener (ApiQueryProvider).
const subscribeForeground = (notify: () => void) => focusManager.subscribe(notify);
const isForeground = () => focusManager.isFocused();

// These are ceilings on work MapLibre actually requests, not a render loop.
// Keeping a modest nonzero covered cap lets the retained texture restore promptly.
export const MAP_FPS = { covered: 15, visible: 60 } as const;
export function useMapRenderBudget(covered: boolean) {
  const suspended = !useSyncExternalStore(subscribeForeground,isForeground,isForeground) || covered;
  // A ceiling, not a forced render loop: no JS boost/timer/prop commit is
  // necessary before the first gesture frame or while rapidly stopping a flick.
  return {suspended,fps:suspended ? MAP_FPS.covered : MAP_FPS.visible};
}
