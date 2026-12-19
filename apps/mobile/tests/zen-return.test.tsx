import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { getJourneyPreview } from '../src/api/journey';
import { JourneyScreen } from '../src/features/journey/journey-screen';

let mockRide: object;
jest.mock('../src/features/journey/active-journey-context', () => ({ useActiveJourney: () => mockRide }));
jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../src/features/journey/journey-plan', () => ({ JourneyPlan: () => null }));
jest.mock('../src/components/brand/wordmark', () => ({ Wordmark: () => null }));
jest.mock('../src/animations/use-morph', () => ({ useMorph: () => ({}) }));
jest.mock('react-native-reanimated', () => ({ View: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

beforeEach(async () => {
  jest.clearAllMocks();
  const journey = await getJourneyPreview('home', 'direct');
  mockRide = {
    status: 'active', mode: 'zen', journey, currentStepIndex: journey!.steps.length - 2,
    remainingMinutes: 3, disruptionIndex: 0, feedStatus: 'live',
  };
});

test('arrival keeps the outgoing Zen scene until Home takes over', async () => {
  const { rerender } = await render(<JourneyScreen />);
  expect(screen.getByText('Chill walk')).toBeVisible();
  mockRide = { ...mockRide, currentStepIndex: (mockRide as { currentStepIndex: number }).currentStepIndex + 1 };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Chill walk')).toBeVisible();
  mockRide = { status: 'idle', arrival: { destination: 'Home' } };
  await rerender(<JourneyScreen />);
  expect(screen.getByText('Chill walk')).toBeVisible();
  expect(router.dismissTo).toHaveBeenCalledWith('/');
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

test('minimizing as the ride ends requests a single dismissal', async () => {
  const { rerender } = await render(<JourneyScreen />);
  await fireEvent.press(screen.getByText('Minimize to map'));
  mockRide = { status: 'idle', arrival: { destination: 'Home' } };
  await rerender(<JourneyScreen />);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});
