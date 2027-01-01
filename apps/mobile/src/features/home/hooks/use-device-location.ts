import { SearchLocationContext, type SearchLocation } from './search-location';
import { createMotionPolicy, type GpsTier } from '../lib/location-power';
import { forgetCamera, readCamera, rememberCamera, type CameraHint } from '../lib/initial-camera';
import {
  Accuracy, getCurrentPositionAsync, getForegroundPermissionsAsync, getLastKnownPositionAsync,
  requestForegroundPermissionsAsync, watchPositionAsync,
  type LocationSubscription, type LocationObject,
} from 'expo-location';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

type Point = [number, number];
let searchRevision = 0;
const LocationContext = createContext<Point | undefined>(undefined);
export type LocationStatus = 'locating' | 'denied' | 'unavailable' | 'approximate';
const StatusContext = createContext({ status: 'locating' as LocationStatus, cameraHint: undefined as CameraHint, retry: () => {} });
export const useLocationStatus = () => useContext(StatusContext);
type Intent = { ride:boolean; pulse:()=>void };
const IntentContext = createContext({ ride: (_active:boolean) => {}, recenter: () => {} });
export function useLocationIntent(activeRide:boolean) {
  const intent = useContext(IntentContext);
  useEffect(() => { intent.ride(activeRide); return () => intent.ride(false); }, [intent, activeRide]);
  return intent.recenter;
}
const cachePolicy = { maxAge: 30_000, requiredAccuracy: 75 };
function usableCachedFix(fix: LocationObject) {
  const age = Date.now() - fix.timestamp;
  return age >= 0 && age <= cachePolicy.maxAge && fix.coords.accuracy != null &&
    fix.coords.accuracy >= 0 && fix.coords.accuracy <= cachePolicy.requiredAccuracy;
}

// Mount on the root Home route even while its first UI is waiting on fonts.
// Home consumes this one owner; mounting Home must not restart GPS.
export function HomeLocationProvider({ enabled, canPrompt, children }: {
  enabled: boolean; canPrompt: boolean; children: ReactNode;
}) {
  const [status, setStatus] = useState<LocationStatus>('locating');
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const [cameraHint, setCameraHint] = useState<CameraHint>();
  const intent = useRef<Intent>({ride:false,pulse:()=>{}});
  const [controller] = useState(() => ({
    ride(active:boolean) { if (active !== intent.current.ride) { intent.current.ride = active; intent.current.pulse(); } },
    recenter() { intent.current.pulse(); },
  }));
  const [near, setNear] = useState<SearchLocation>();
  const expiry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const publishSearch = useCallback((lon: number, lat: number, timestamp: number) => {
    clearTimeout(expiry.current);
    const remaining = timestamp + 120_000 - Date.now();
    if (!(remaining > 0)) { setNear(undefined); return; }
    const x = Number(lon.toFixed(3)), y = Number(lat.toFixed(3));
    const key = ++searchRevision;
    setNear(prev => prev?.lon === x && prev.lat === y ? prev : {lon: x, lat: y, key});
    expiry.current = setTimeout(() => setNear(undefined), remaining);
  }, []);
  useEffect(() => () => clearTimeout(expiry.current), []);
  const point = useHomeLocationAcquisition(enabled, canPrompt, setStatus, attempt, setCameraHint, intent, publishSearch);
  useEffect(() => { if (!point) setNear(undefined); }, [point]);
  const statusValue = useMemo(() => ({status, retry, cameraHint}), [status, retry, cameraHint]);
  return createElement(IntentContext.Provider,{value:controller},createElement(StatusContext.Provider, {value: statusValue},
    createElement(LocationContext.Provider, { value: enabled ? point : undefined },
      createElement(SearchLocationContext.Provider, {value: enabled && point ? near : undefined}, children))));

}

export function useDeviceLocation(enabled: boolean) {
  const point = useContext(LocationContext);
  return enabled ? point : undefined;
}

export function useHomeLocationAcquisition(enabled: boolean, canPrompt: boolean, report?: (status: LocationStatus) => void, attempt = 0, hint?: (value: CameraHint) => void, intent?: {current:Intent}, publishSearch?: (lon:number, lat:number, timestamp:number) => void) {
  const [location, setLocation] = useState<[number, number]>();
  const watchQueue = useRef(Promise.resolve());
  const requested = useRef(false);
  const pending = useRef<ReturnType<typeof requestForegroundPermissionsAsync> | undefined>(undefined);

  const [waitingForUi, setWaitingForUi] = useState(false);
  const readyRef = useRef(canPrompt);
  readyRef.current = canPrompt;
  // Loading fonts is not a location dependency for previously granted permission.
  const promptNow = waitingForUi && canPrompt;
  useEffect(() => {
    if (!enabled) { setLocation(undefined); hint?.(undefined); return; }
    let epoch = 0;
    let running = false;
    let sub: LocationSubscription | undefined;

    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let scheduledDeadline: number | undefined;
    function clearIdleTimer() {
      clearTimeout(idleTimer);
      idleTimer = undefined;
      scheduledDeadline = undefined;
    }
    function stop() {
      clearIdleTimer();
      if (intent) intent.current.pulse = () => {};
      ++epoch;
      running = false;
      sub?.remove();
      sub = undefined;
    }

    async function start() {
      if (running) return;
      running = true;
      report?.('locating');
      let allowed = false;
      const token = ++epoch;
      let approximate = false;
      let live = false;
      let newestTimestamp = -Infinity;
      function publish({ timestamp, coords: { longitude, latitude, accuracy } }: LocationObject) {
        if (epoch !== token || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
        if (Number.isFinite(timestamp)) {
          // A first watch event may itself be a batched/cached platform fix.
          if (timestamp < newestTimestamp || Date.now() - timestamp > cachePolicy.maxAge ||
            timestamp - Date.now() > 5000) return false;
          newestTimestamp = timestamp;
        }
        if (!approximate) rememberCamera(longitude, latitude, timestamp, accuracy);
        publishSearch?.(longitude, latitude, timestamp);
        setLocation(prev => prev?.[0] === longitude && prev[1] === latitude ? prev : [longitude, latitude]);
        return true;
      }
      try {
        let permission = await getForegroundPermissionsAsync();
        if (epoch !== token) return;
        if (!permission.granted) {
          hint?.(null);
          if (permission.status === 'denied') forgetCamera();
          if (permission.canAskAgain && !requested.current && !readyRef.current) {
            setWaitingForUi(true);
            return;
          }
          if (!pending.current && permission.canAskAgain && !requested.current) {
            requested.current = true;
            pending.current = requestForegroundPermissionsAsync().finally(() => { pending.current = undefined; });
          }
          if (pending.current) permission = await pending.current;
        }
        if (epoch !== token) return;
        if (!permission.granted) { forgetCamera(); hint?.(null); report?.('denied'); setLocation(undefined); return; }

        allowed = true;
        approximate = Platform.OS === 'android' && permission.android?.accuracy === 'coarse';
        if (approximate) {
          // Never reuse a previously granted precise location on a downgraded permission.
          forgetCamera(); hint?.(null); report?.('approximate');
        }
        // A stale, missing or failed cache must never block the live subscription.
        // Android's high-priority watch may wait for GNSS even when the fused
        // provider can already supply an accurate network position indoors.
        // One foreground-only seed on cache miss, not a second ongoing watch.
        if (!approximate) void getLastKnownPositionAsync(cachePolicy).catch(() => null).then(async cached => {
          if (epoch !== token || live) return;
          if (cached && usableCachedFix(cached) && publish(cached)) return;
          if (Platform.OS !== 'android') return;
          const first = await getCurrentPositionAsync({ accuracy: Accuracy.Balanced, mayShowUserSettingsDialog: false });
          if (epoch === token && !live && usableCachedFix(first)) publish(first);
        }).catch(() => {});
        const policy = createMotionPolicy();
        let desired: GpsTier | undefined;
        let revision = 0;
        function refresh() {
          if (epoch !== token) return;
          const deadline = policy.idleAt();
          const left = deadline - Date.now();
          const idle = approximate || (!intent?.current.ride && left <= 0);
          const nextDeadline = !approximate && !intent?.current.ride && left > 0 && Number.isFinite(left)
            ? deadline : undefined;
          if (nextDeadline !== scheduledDeadline) {
            clearIdleTimer();
            if (nextDeadline !== undefined) {
              scheduledDeadline = nextDeadline;
              idleTimer = setTimeout(() => {
                scheduledDeadline = undefined;
                idleTimer = undefined;
                refresh();
              }, left);
            }
          }
          const tier = idle ? 'idle' : 'precise';
          if (tier === desired) return;
          desired = tier;
          const generation = ++revision;
          sub?.remove(); sub = undefined;
          const current = () => epoch === token && revision === generation;
          // Serialize native subscription installation, including quick background/resume.
          watchQueue.current = watchQueue.current.then(async () => {
            if (!current()) return;
            // Android can defer the watch behind an accuracy-settings dialog.
            // Start with the providers already enabled after the foreground grant.
            const watch = await watchPositionAsync({
              ...(idle
                ? { accuracy: Accuracy.Balanced, distanceInterval: 5, timeInterval: 5000 }
                : { accuracy: Accuracy.High, distanceInterval: 0, timeInterval: 0 }),
              mayShowUserSettingsDialog: false,
            },
              fix => {
                if (!current()) return;
                if (!approximate && idle && (fix.coords.accuracy == null || fix.coords.accuracy > 35)) {
                  policy.intent(Date.now()); refresh(); return; // reacquire rather than displaying a coarse jump
                }
                if (!publish(fix)) return;
                live = true;
                if (approximate) return;
                policy.observe([fix.coords.longitude,fix.coords.latitude],fix.coords.speed,fix.coords.accuracy,Date.now());
                refresh();
              });
            if (current()) sub = watch; else watch.remove();
          }).catch(() => {
            if (current()) { stop(); report?.('unavailable'); setLocation(undefined); }
          });
        }
        if (intent) intent.current.pulse = () => { policy.intent(Date.now()); refresh(); };
        refresh();
        if (!approximate && hint) hint(readCamera());
      } catch {
        if (epoch === token) { running = false; if (!allowed) hint?.(null); report?.('unavailable'); setLocation(undefined); }
      }
    }

    const state = AppState.addEventListener('change', value => {
      if (value === 'active') void start();
      else { stop(); setLocation(undefined); hint?.(undefined); }
    });
    if (AppState.currentState == null || AppState.currentState === 'active') void start();
    return () => { state.remove(); stop(); };
  }, [enabled, promptNow, report, attempt, hint, intent, publishSearch]);

  return location;
}
