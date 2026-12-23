import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { getJourneyPreview, createRideCountdown, rideStepTitle } from '../../src/services/journey/journey';
import { journeySessions } from '../../src/services/journey/journey-sessions';
jest.mock('../../src/features/journey/data/journey-history-storage', () => ({ journeyHistoryStorage: { read: async () => null, write: async () => {} } }));
import { ActiveJourneyProvider, useActiveJourney } from '../../src/features/journey/hooks/active-journey-context';

function sampleCueCount(steps: { action: string; stops?: number }[]) {
  return steps.length + steps.filter(step => step.action === 'Enjoy the ride' && step.stops !== 1).length;
}

function wrapper({ children }: { children: ReactNode }) {
  return <ActiveJourneyProvider>{children}</ActiveJourneyProvider>;
}

test('automatic simulation is off for each new ride and starts only when enabled', async () => {
  const subscribe = jest.spyOn(journeySessions, 'subscribe').mockReturnValue(() => {});
  const { result, unmount } = await renderHook(() => useActiveJourney(), { wrapper });
  try {
    await act(async () => { await result.current.startJourney({ destinationId: 'home', routeId: 'direct' }); });
    expect(result.current.autoSimulate).toBe(false);
    expect(subscribe).not.toHaveBeenCalled();

    await act(() => { result.current.setAutoSimulate(true); });
    expect(subscribe).toHaveBeenCalledTimes(1);
    await act(async () => { result.current.endJourney(); });
    await act(async () => { await result.current.startJourney({ destinationId: 'home', routeId: 'direct' }); });
    expect(result.current.autoSimulate).toBe(false);
    expect(subscribe).toHaveBeenCalledTimes(1);
  } finally {
    unmount();
    subscribe.mockRestore();
  }
});

test('buildJourneySteps produces Rehovot steps with valid coordinates', async () => {
  const journey = await getJourneyPreview('azrieli', 'recommended', { pickupMinutes: 0, dropoff: false });
  expect(journey).toBeDefined();
  if (!journey) throw new Error('Missing journey preview');

  expect(journey.steps.length).toBeGreaterThanOrEqual(4);
  expect(journey.steps[0].action).toBe('Chill walk');
  expect(journey.steps.at(-1)?.kind).toBe('arrived');
  for (const step of journey.steps) {
    expect(step.coordinates).toHaveLength(2);
    expect(step.coordinates[0]).toBeGreaterThan(34.7);
    expect(step.coordinates[1]).toBeGreaterThan(31.8);
  }
});

test('ActiveJourneyProvider starts, simulates steps, reroutes, and completes a trip', async () => {
  const { result, unmount } = await renderHook(() => useActiveJourney(), { wrapper });
  expect(result.current.status).toBe('idle');

  await act(() => {
    result.current.setAutoSimulate(false);
  });

  await act(async () => {
    const started = await result.current.startJourney({ destinationId: 'azrieli', routeId: 'recommended' });
    expect(started).toBe(true);
  });

  expect(result.current.status).toBe('active');
  expect(result.current.currentStepIndex).toBe(0);

  await act(() => {
    result.current.advanceStep();
  });
  expect(result.current.currentStepIndex).toBe(1);

  await act(() => {
    result.current.triggerDisruption();
  });
  expect(result.current.status).toBe('disrupted');
  expect(result.current.mode).toBe('updates');

  await act(() => {
    result.current.acknowledgeDisruption();
  });
  expect(result.current.status).toBe('active');

  const previousHistory = await journeySessions.listHistory();
  const steps = result.current.journey?.steps ?? [];
  await act(() => {
    for (let index = result.current.currentStepIndex; index < sampleCueCount(steps); index += 1) {
      result.current.advanceStep();
    }
  });
  expect(result.current.status).toBe('idle');
  expect(result.current.remainingMinutes).toBe(0);
  expect(result.current.journey).toBeUndefined();
  expect(result.current.arrival?.destination).toBeDefined();
  expect(await journeySessions.listHistory()).toHaveLength(previousHistory.length + 1);
  await act(() => { result.current.dismissArrival(); });
  expect(result.current.arrival).toBeUndefined();
  expect(result.current.status).toBe('idle');
  unmount();
});

test.each(['recommended', 'fastest', 'direct'])('%s countdown follows the planned duration and never rises', async (id) => {
  for (const pickupMinutes of [0, 15]) {
    const ride = await getJourneyPreview('home', id, { pickupMinutes, dropoff: !!pickupMinutes });
    if (!ride) throw new Error('Missing route');
    const countdown = createRideCountdown(ride.route, ride.steps);
    const times = ride.steps.map((_, index) => countdown(index));
    expect(times[0]).toBe(ride.route.minutes);
    expect(times.at(-1)).toBe(0);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(ride.scenario.journeyTime).toBe(ride.route.minutes - 3);
  }
});

test('a changed bus does not rename a connecting rail service', async () => {
  const ride = await getJourneyPreview('home', 'recommended');
  const bus = ride!.steps.find((step) => step.kind === 'bus')!;
  const rail = ride!.steps.find((step) => step.kind === 'lightRail')!;
  expect(rideStepTitle(bus, '66')).toContain('Board 66');
  expect(rideStepTitle(rail, '66')).toContain('Board R1');
});

test('arrival clears automatically without requiring a dismissal', async () => {
  jest.useFakeTimers();
  try {
    const { result, unmount } = await renderHook(() => useActiveJourney(), { wrapper });
    await act(async () => {
      result.current.setAutoSimulate(false);
      await result.current.startJourney({ destinationId: 'home', routeId: 'direct' });
    });
    const steps = result.current.journey!.steps;
    await act(async () => {
      for (let i = 0; i < sampleCueCount(steps); i++) result.current.advanceStep();
    });
    expect(result.current.arrival?.destination).toBe('Home');
    await act(async () => { jest.advanceTimersByTime(3500); });
    expect(result.current.arrival).toBeUndefined();
    expect(result.current.status).toBe('idle');
    unmount();
  } finally {
    jest.useRealTimers();
  }
});

test('completion goes directly from final guidance to Home without publishing an extra map target', async () => {
  const observed: string[] = [];
  const { result, unmount } = await renderHook(() => {
    const ride = useActiveJourney();
    observed.push(ride.journey?.steps[ride.currentStepIndex].kind ?? ride.status);
    return ride;
  }, { wrapper });
  await act(async () => {
    result.current.setAutoSimulate(false);
    await result.current.startJourney({ destinationId: 'home', routeId: 'direct' });
  });
  const steps = result.current.journey!.steps;
  await act(async () => {
    for (let i = 0; i < sampleCueCount(steps) - 2; i++) result.current.advanceStep();
  });
  expect(observed.at(-1)).toBe('walk');
  await act(async () => { result.current.advanceStep(); });
  expect(observed).not.toContain('arrived');
  expect(result.current.arrival?.destination).toBe('Home');
  expect(result.current.status).toBe('idle');
  unmount();
});

test('bus and rail exit cues keep the same ride and progress until alighting', async () => {
  const { result, unmount } = await renderHook(() => useActiveJourney(), { wrapper });
  await act(async () => {
    result.current.setAutoSimulate(false);
    await result.current.startJourney({ destinationId: 'home', routeId: 'recommended' });
  });
  const steps = result.current.journey!.steps;
  expect(steps.filter(step => step.action === 'Get off next')).toHaveLength(0);
  const rides = steps.filter(step => step.action === 'Enjoy the ride');
  expect(rides.map(step => step.kind)).toEqual(['bus', 'lightRail']);
  for (const ride of rides) {
    const index = steps.indexOf(ride);
    const advance = index - result.current.currentStepIndex;
    await act(() => {
      for (let i = 0; i < advance; i++) result.current.advanceStep();
    });
    expect(result.current.journey!.steps[index].action).toBe('Enjoy the ride');
    const before = result.current.remainingMinutes;
    await act(() => { result.current.advanceStep(); });
    expect(result.current.currentStepIndex).toBe(index);
    expect(result.current.journey!.steps).toHaveLength(steps.length);
    expect(result.current.journey!.steps[index]).toMatchObject({
      id: ride.id, action: 'Get off next', stopName: ride.stopName, coordinates: ride.coordinates,
    });
    expect(result.current.remainingMinutes).toBeLessThanOrEqual(before);
    await act(() => { result.current.advanceStep(); });
    expect(result.current.currentStepIndex).toBe(index + 1);
    expect(result.current.journey!.steps[index].action).toBe('Enjoy the ride');
  }
  unmount();
});

test('the demo ride pauses offscreen at app level and resumes without catching up', async () => {
  const { focusManager } = require('@tanstack/react-query');
  jest.useFakeTimers();
  focusManager.setFocused(true);
  const { result, unmount } = await renderHook(() => useActiveJourney(), { wrapper });
  try {
    await act(async () => { await result.current.startJourney({ destinationId: 'home', routeId: 'direct' }); });
    await act(() => { result.current.setAutoSimulate(true); });
    const initial = result.current.currentStepIndex;
    await act(async () => { focusManager.setFocused(false); jest.advanceTimersByTime(60000); });
    expect(result.current.currentStepIndex).toBe(initial);
    await act(async () => { focusManager.setFocused(true); jest.advanceTimersByTime(4999); });
    expect(result.current.currentStepIndex).toBe(initial);
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(result.current.currentStepIndex).toBe(initial + 1);
  } finally {
    await unmount();
    focusManager.setFocused(undefined);
    jest.useRealTimers();
  }
});

test('only explicit acceptance changes the sample service on a reroute', async () => {
  const { result, unmount } = await renderHook(() => useActiveJourney(), {wrapper});
  await act(async () => { await result.current.startJourney({destinationId:'home',routeId:'recommended'}); });
  const acknowledge = async (apply?:boolean) => {
    await act(async () => result.current.triggerDisruption());
    await act(async () => result.current.acknowledgeDisruption(apply));
  };
  await acknowledge(); // delay
  await acknowledge(false); // keep original on first reroute
  expect(result.current.routeLine).toBeUndefined();
  await acknowledge(); // slower service
  await acknowledge(); // delay
  await acknowledge(true); // accept the reroute
  expect(result.current.routeLine).toBe('66');
  await unmount();
});

test('countdown reads each duration once across ordinary and exit cues', async () => {
  const ride = (await getJourneyPreview('home', 'recommended'))!;
  let reads = 0;
  const steps = Array.from({ length: 100 }, () => ({
    ...ride.steps[0], get minutes() { reads++; return 2; },
  }));
  const countdown = createRideCountdown({ ...ride.route, minutes: 200, pickupMinutes: 0 }, steps);
  for (let i = 0; i < steps.length; i++) {
    expect(countdown(i)).toBe(200 - 2 * i);
    expect(countdown(i, 1)).toBe(199 - 2 * i);
  }
  expect(reads).toBe(100);
});
