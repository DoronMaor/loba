import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { exitGuidance, getJourneyPreview } from '../../src/services/journey/journey';
import { JourneyScreen } from '../../src/features/journey/screens/journey-screen';

let mockRide: object;
let mockParams: { destinationId?: string } = {};
jest.mock('../../src/features/journey/hooks/active-journey-context', () => ({ useActiveJourney: () => mockRide }));
jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../src/features/home/components/home-map', () => ({ HomeMap: () => null }));
jest.mock('../../src/components/brand/wordmark', () => ({ Wordmark: () => null }));
jest.mock('../../src/animations/use-morph', () => ({ useMorph: () => ({}) }));
jest.mock('react-native-reanimated', () => ({ View: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

beforeEach(async () => {
  jest.clearAllMocks();
  mockParams = {};
  const journey = await getJourneyPreview('home', 'direct');
  mockRide = {
    status: 'active', mode: 'zen', journey, currentStepIndex: journey!.steps.length - 2,
    remainingMinutes: 3, disruptionIndex: 0, feedStatus: 'live',
  };
});

test('arrival keeps the outgoing Zen scene until Home takes over', async () => {
  const { rerender } = await render(<JourneyScreen />);
  expect(screen.getByText('Walk to Home')).toBeVisible();
  mockRide = { ...mockRide, currentStepIndex: (mockRide as { currentStepIndex: number }).currentStepIndex + 1 };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Walk to Home')).toBeVisible();
  mockRide = { status: 'idle', arrival: { destination: 'Home' } };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Walk to Home')).toBeVisible();
  expect(router.dismissTo).toHaveBeenCalledWith('/');
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

test('minimizing as the ride ends requests a single dismissal', async () => {
  const { rerender } = await render(<JourneyScreen />);
  expect(screen.queryByText('View journey')).toBeNull();
  await fireEvent.press(screen.getByText('Minimize to map'));
  mockRide = { status: 'idle', arrival: { destination: 'Home' } };
  await rerender(<JourneyScreen />);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

test('Zen warns within the ride and keeps the transfer as the next step', async () => {
  const journey = (await getJourneyPreview('home', 'recommended'))!;
  const index = journey.steps.findIndex(step => step.action === 'Enjoy the ride');
  mockRide = { ...mockRide, journey, currentStepIndex: index };
  const { rerender } = await render(<JourneyScreen />);
  expect(screen.getByText('Your planned exit')).toBeVisible();
  const next = 'Change at ' + journey.steps[index].stopName;
  expect(screen.getByText(next)).toBeVisible();
  const steps = journey.steps.map((step, i) => i === index ? exitGuidance(step) : step);
  mockRide = { ...mockRide, journey: { ...journey, steps } };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Check the stop sign')).toBeVisible();
  expect(screen.getByRole('header', {name: steps[index].stopName})).toBeVisible();
  expect(screen.queryByText(/1 stop remaining/)).toBeNull();
  expect(screen.getByText(next)).toBeVisible();
});

test('an unresolved update replaces only the guidance, not the ride header or navigation', async () => {
  const acknowledgeDisruption = jest.fn();
  const { rerender } = await render(<JourneyScreen />);
  const header = screen.getByText('Sample ride');
  mockRide = { ...mockRide, status: 'disrupted', mode: 'updates', acknowledgeDisruption };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Sample ride')).toBe(header);
  await fireEvent.press(screen.getByText('Return to guidance'));
  expect(acknowledgeDisruption).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  mockRide = { ...mockRide, status: 'active', mode: 'zen' };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Sample ride')).toBe(header);
  expect(screen.getByText('Walk to Home')).toBeVisible();
});

test('failed direct-link start exits loading after the provider changes status', async () => {
  let resolve!: (ok: boolean) => void;
  const startJourney = jest.fn(() => new Promise<boolean>(r => { resolve = r; }));
  mockParams = { destinationId: 'unavailable' };
  mockRide = { status: 'idle', startJourney };
  const { rerender } = await render(<JourneyScreen />);
  mockRide = { ...mockRide, status: 'loading' };
  await rerender(<JourneyScreen />);
  await act(async () => { resolve(false); });
  mockRide = { ...mockRide, status: 'idle' };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Journey unavailable')).toBeVisible();
  expect(startJourney).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Home'));
  expect(router.dismissTo).toHaveBeenCalledWith('/');
});

test('a sample reroute requires an explicit choice; reading the map and Android Back leave it pending', async () => {
  const { BackHandler } = require('react-native');
  const handlers = jest.spyOn(BackHandler, 'addEventListener');
  const ack = jest.fn();
  mockRide = {...mockRide, status:'disrupted', mode:'updates', disruptionIndex:1, acknowledgeDisruption:ack};
  const view = await render(<JourneyScreen/>);
  expect(screen.getByText('Keep original route')).toBeVisible();
  await fireEvent.press(screen.getByRole('button',{ name:'Review on map'}));
  expect(ack).not.toHaveBeenCalled();
  await act(async () => { const back = handlers.mock.calls.at(-1)?.[1] as (() => boolean); expect(back()).toBe(true); });
  expect(ack).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button',{ name:'Keep original route'}));
  expect(ack).toHaveBeenLastCalledWith(false);
  await fireEvent.press(screen.getByRole('button',{ name:/Use line.*66/}));
  expect(ack).toHaveBeenLastCalledWith(true);
  await view.unmount(); handlers.mockRestore();
});

test('zero-buffer transfer and missed connection use both exact stops, never promise another vehicle', async () => {
  const journey = (await getJourneyPreview('home', 'recommended'))!;
  const i = journey.steps.findIndex(step => step.kind === 'transfer');
  mockRide = {...mockRide, journey, currentStepIndex:i, feedStatus:'stale'};
  await render(<JourneyScreen/>);
  expect(screen.getByText(/signed destination is not supplied/)).toBeVisible();
  expect(screen.getByText(/No spare time/)).toBeVisible();
  expect(screen.getByText('Weizmann Institute')).toBeVisible();
  expect(screen.getByText('Rehovot Train Station')).toBeVisible();
  expect(screen.getByText(/Prediction stale/)).toBeVisible();
  await fireEvent.press(screen.getByRole('button',{name:'Missed the connection?'}));
  expect(screen.getByText(/No later service is confirmed/)).toBeVisible();
});

test('boarding distinguishes the quoted stop from the unknown signed destination', async () => {
  const journey = (await getJourneyPreview('home', 'recommended'))!;
  const i = journey.steps.findIndex(step => step.action === 'Wait here');
  mockRide = {...mockRide, journey, currentStepIndex:i, feedStatus:'scheduled', source:'server'};
  await render(<JourneyScreen/>);
  expect(screen.getByRole('header',{name:/Find bus.*51/})).toBeVisible();
  expect(screen.getByText(/signed destination is not supplied/)).toBeVisible();
  expect(screen.getByText('Herzl / Menucha VeNachala')).toBeVisible();
  expect(screen.getByText('Schedule only')).toBeVisible();
  expect(screen.queryByText('Sample ride')).toBeNull();
  expect(screen.queryByText('Show simulation controls')).toBeNull();
});
