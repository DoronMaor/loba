import { privateRideRequest } from '@/entities/private-ride-params';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import { runWhileForeground } from '@/lib/lifecycle/foreground-work';
import { journeySessions, type JourneySession } from '@/services/journey/journey-sessions';
import { playHaptic } from '@/components/ui/selection-feedback';
import { exitGuidance, getJourneyPreview, createRideCountdown, type JourneyFeedStatus } from '@/services/journey/journey';
import type { RouteRequest } from '@/services/planning/planning';

export type JourneyStatus = 'idle' | 'loading' | 'active' | 'disrupted';
export type JourneyMode = 'zen' | 'updates';

export interface StartJourneyParams {
  destinationId?: string;
  routeId?: string;
  origin?: string;
  pickup?: string;
  schedule?: RouteRequest['schedule'];
  dropoff?: string;
}

type JourneyPreview = NonNullable<Awaited<ReturnType<typeof getJourneyPreview>>>;

export type ArrivalSummary = {
  destination: string;
  detail: string;
  expected: string;
  actual: string;
  minutes: number;
};

interface ActiveJourneyContextValue {
  status: JourneyStatus;
  mode: JourneyMode;
  journey?: JourneyPreview;
  source?: JourneySession['source'];
  arrival?: ArrivalSummary;
  currentStepIndex: number;
  remainingMinutes: number;
  routeLine?: string;
  disruptionIndex: number;
  acknowledgedUpdate?: string;
  feedStatus: JourneyFeedStatus;
  autoSimulate: boolean;
  startJourney: (params: StartJourneyParams) => Promise<boolean>;
  setMode: (mode: JourneyMode) => void;
  advanceStep: () => void;
  triggerDisruption: () => void;
  acknowledgeDisruption: (applyChange?: boolean) => void;
  setFeedStatus: (feedStatus: JourneyFeedStatus) => void;
  setAutoSimulate: (enabled: boolean) => void;
  endJourney: () => void;
  dismissArrival: () => void;
}

interface ActiveJourneyActions {
  startJourney: (params: StartJourneyParams) => Promise<boolean>;
  setMode: (mode: JourneyMode) => void;
  advanceStep: () => void;
  triggerDisruption: () => void;
  acknowledgeDisruption: (applyChange?: boolean) => void;
  setFeedStatus: (feedStatus: JourneyFeedStatus) => void;
  setAutoSimulate: (enabled: boolean) => void;
  endJourney: () => void;
  dismissArrival: () => void;
}

const ActiveJourneyContext = createContext<ActiveJourneyContextValue | null>(null);
const ActiveJourneyActionsContext = createContext<ActiveJourneyActions | null>(null);

export function ActiveJourneyProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<JourneyStatus>('idle');
  const [mode, setMode] = useState<JourneyMode>('zen');
  const [journey, setJourney] = useState<JourneyPreview>();
  const [arrival, setArrival] = useState<ArrivalSummary>();
  const dismissArrival = useCallback(() => setArrival(undefined), []);
  useEffect(() => {
    if (!arrival) return;
    const timer = setTimeout(dismissArrival, 3500);
    return () => clearTimeout(timer);
  }, [arrival, dismissArrival]);
  const [cursor, setCursor] = useState({ index: 0, exiting: false });
  const currentStepIndex = cursor.index;
  const guidedJourney = useMemo(() => {
    if (!journey || !cursor.exiting) return journey;
    const steps = journey.steps.slice();
    steps[cursor.index] = exitGuidance(steps[cursor.index]);
    return { ...journey, steps };
  }, [journey, cursor]);
  const [routeLine, setRouteLine] = useState<string>();
  const [disruptionIndex, setDisruptionIndex] = useState(0);
  const [acknowledgedUpdate, setAcknowledgedUpdate] = useState<string>();
  const [feedStatus, setFeedStatus] = useState<JourneyFeedStatus>('scheduled');
  const [autoSimulate, setAutoSimulate] = useState(false);
  const completedRef = useRef(false);
  const stepCursor = useRef(cursor);

  const session = useRef<JourneySession | undefined>(undefined);
  const starting = useRef(false);
  const startJourney = useCallback(async (params: StartJourneyParams) => {
    if (starting.current || session.current) return false;
    starting.current = true;
    setArrival(undefined);
    setStatus('loading');
    const request: RouteRequest = {
      origin: params.origin,
      schedule: params.schedule,
      ...privateRideRequest(params.pickup, params.dropoff),
    };
    try {
      const result = await journeySessions.start(params.destinationId, params.routeId, request);
      if (!result) {
        setJourney(undefined);
        setStatus('idle');
        return false;
      }
      completedRef.current = false;
      stepCursor.current = { index: 0, exiting: false };
      session.current = result;
      setJourney(result.preview);
      setCursor(stepCursor.current);
      setRouteLine(undefined);
      setDisruptionIndex(0);
      setAcknowledgedUpdate(undefined);
      setFeedStatus(result.source === 'simulated' ? 'simulated' : 'live');
      setAutoSimulate(false);
      setMode('zen');
      setStatus('active');
      return true;
    } catch {
      setJourney(undefined);
      setStatus('idle');
      return false;
    } finally { starting.current = false; }
  }, []);

  const triggerDisruption = useCallback(() => {
    if (status !== 'active') return;
    playHaptic('warning');
    setStatus('disrupted');
    setMode('updates');
  }, [status]);

  const acknowledgeDisruption = useCallback((applyChange = false) => {
    if (!journey) return;
    const info = journey.scenario.disruptions[disruptionIndex];
    if (applyChange && info?.rerouteLine) setRouteLine(info.rerouteLine);
    setAcknowledgedUpdate(info?.rerouteLine && !applyChange ? undefined : info?.title);
    setDisruptionIndex((prev) => (prev + 1) % journey.scenario.disruptions.length);
    setStatus('active');
    setMode('zen');
  }, [journey, disruptionIndex]);

  const reset = useCallback(() => {
    session.current = undefined;
    setStatus('idle');
    setJourney(undefined);
    setCursor({ index: 0, exiting: false });
    setRouteLine(undefined);
    setAcknowledgedUpdate(undefined);
    setMode('zen');
  }, []);

  const finish = useCallback(async function finishRide(reason: 'completed' | 'cancelled') {
    const current = session.current;
    if (!current || completedRef.current) return;
    completedRef.current = true;
    try {
      await journeySessions.end(current.id, reason, routeLine);
    } catch {
      // No success state until the adapter acknowledges; preserve the same session for retry.
      setAutoSimulate(false);
      completedRef.current = false;
      Alert.alert('Ride not saved', 'Check your connection and try again.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Retry', onPress: () => { void finishRide(reason); } },
      ]);
      return;
    }
    if (reason === 'completed') {
      const { trip, scenario } = current.preview;
      playHaptic('success');
      setArrival({ destination: trip.destination.name, detail: trip.destination.detail,
        expected: scenario.arrival, actual: scenario.actualArrival, minutes: scenario.journeyTime });
    }
    reset();
  }, [reset, routeLine]);
  const endJourney = useCallback(() => { void finish('cancelled'); }, [finish]);
  const completeNow = useCallback(() => { void finish('completed'); }, [finish]);
  const advanceStep = useCallback(() => {
    if (!journey || completedRef.current) return;
    // Resolve completion before publishing an intermediate map target.
    // The cursor also handles multiple advances batched in one render.
    const { index, exiting } = stepCursor.current;
    const step = journey.steps[index];
    if (step.action === 'Enjoy the ride' && !exiting) {
      stepCursor.current = { index, exiting: true };
      setCursor(stepCursor.current);
      return;
    }
    const next = index + 1;
    if (!journey.steps[next] || journey.steps[next].kind === 'arrived') {
      completeNow();
      return;
    }
    stepCursor.current = { index: next, exiting: journey.steps[next].stops === 1 };
    setCursor(stepCursor.current);
  }, [journey, completeNow]);

  useEffect(() => {
    if (status !== 'active' || !journey) return;
    if (!session.current) return;
    const { id, source } = session.current;
    if (source === 'simulated' && !autoSimulate) return;
    const subscribe = () => journeySessions.subscribe(id, advanceStep);
    return source === 'simulated' ? runWhileForeground(subscribe) : subscribe();
  }, [autoSimulate, status, journey, advanceStep]);

  const countdown = useMemo(() => journey && createRideCountdown(journey.route, journey.steps), [journey]);
  const remainingMinutes = countdown?.(currentStepIndex,
    cursor.exiting ? guidedJourney?.steps[currentStepIndex].minutes : undefined) ?? 0;

  const actions = useMemo<ActiveJourneyActions>(() => ({
    startJourney,
    setMode,
    advanceStep,
    triggerDisruption,
    acknowledgeDisruption,
    setFeedStatus,
    setAutoSimulate,
    endJourney,
    dismissArrival,
  }), [
    startJourney,
    advanceStep,
    triggerDisruption,
    acknowledgeDisruption,
    endJourney,
    dismissArrival,
  ]);

  const value = useMemo<ActiveJourneyContextValue>(() => ({
    status,
    mode,
    journey: guidedJourney,
    source: session.current?.source,
    arrival,
    currentStepIndex,
    remainingMinutes,
    routeLine,
    disruptionIndex,
    acknowledgedUpdate,
    feedStatus,
    autoSimulate,
    ...actions,
  }), [
    status,
    mode,
    guidedJourney,
    arrival,
    currentStepIndex,
    remainingMinutes,
    routeLine,
    disruptionIndex,
    acknowledgedUpdate,
    feedStatus,
    autoSimulate,
    actions,
  ]);

  return (
    <ActiveJourneyActionsContext.Provider value={actions}>
      <ActiveJourneyContext.Provider value={value}>
        {children}
      </ActiveJourneyContext.Provider>
    </ActiveJourneyActionsContext.Provider>
  );
}

export function useActiveJourneyActions() {
  const ctx = useContext(ActiveJourneyActionsContext);
  if (!ctx) throw new Error('useActiveJourneyActions must be used within ActiveJourneyProvider');
  return ctx;
}

export function useActiveJourney() {
  const ctx = useContext(ActiveJourneyContext);
  if (!ctx) throw new Error('useActiveJourney must be used within ActiveJourneyProvider');
  return ctx;
}
