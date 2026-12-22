import { focusManager } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

// Reuse the app's single native AppState listener (ApiQueryProvider).
const subscribeForeground = (notify: () => void) => focusManager.subscribe(notify);
const isForeground = () => focusManager.isFocused();

// These are ceilings on work MapLibre actually requests, not a render loop.
// Keeping a modest nonzero covered cap lets the retained texture restore promptly.
export const MAP_FPS = { covered: 15, idle: 30, motion: 60 } as const;

export function useMapRenderBudget(covered: boolean) {
  const suspended = !useSyncExternalStore(subscribeForeground, isForeground, isForeground) || covered;
  const [regionMoving, setRegionMoving] = useState(false);
  const [animationInFlight, setAnimationInFlight] = useState(false);
  const end = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deadline = useRef(0);
  const clearTimer = useCallback(() => {
    if (end.current !== undefined) clearTimeout(end.current);
    end.current = undefined;
    deadline.current = 0;
  }, []);
  useEffect(() => {
    if (suspended) { setRegionMoving(false); setAnimationInFlight(false); }
    return clearTimer;
  }, [suspended, clearTimer]);

  // No polling, per-frame JS listener or idle timer. Independent marker movement
  // in Explore can animate even when the camera has not changed.
  const boostMotion = useCallback((duration: number) => {
    if (suspended || duration <= 0 || Date.now() + duration <= deadline.current) return;
    clearTimer();
    deadline.current = Date.now() + duration;
    setAnimationInFlight(true);
    end.current = setTimeout(() => {
      end.current = undefined; deadline.current = 0; setAnimationInFlight(false);
    }, duration);
  }, [suspended, clearTimer]);
  const regionWillMove = useCallback(() => { if (!suspended) setRegionMoving(true); }, [suspended]);
  const regionSettled = useCallback(() => { if (!suspended) setRegionMoving(false); }, [suspended]);

  return { suspended, boostMotion, regionWillMove, regionSettled,
    fps: suspended ? MAP_FPS.covered : regionMoving || animationInFlight ? MAP_FPS.motion : MAP_FPS.idle };
}
