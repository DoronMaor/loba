import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { playHaptic } from '../src/components/selection-feedback';
import { handleOffset, StartRideSlider } from '../src/features/planning/start-ride-slider';

const mockStart = jest.fn();
let mockPan: {
  onBegin(): void;
  onFinalize(): void;
  onUpdate(event: { translationX: number }): void;
  onDeactivate(event: { translationX: number; canceled: boolean }): void;
};

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('../src/features/journey/active-journey-context', () => ({
  useActiveJourney: () => ({ startJourney: mockStart }),
}));
jest.mock('../src/components/selection-feedback', () => ({ playHaptic: jest.fn() }));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: (config: typeof mockPan) => { mockPan = config; return config; },
}));
jest.mock('react-native-reanimated', () => ({
  View: require('react-native').View,
  Text: require('react-native').Text,
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => object) => style(),
  cancelAnimation: jest.fn(),
  withSpring: (value: number) => value,
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
}));

beforeEach(async () => {
  jest.clearAllMocks();
  await render(<StartRideSlider params={{ routeId: 'direct' }} />);
  await fireEvent(screen.getByTestId('start-ride-slider'), 'layout', { nativeEvent: { layout: { width: 356 } } });
});

test('only a rightward release at or beyond 80% starts the ride and confirms it once', async () => {
  mockStart.mockResolvedValue(true);
  await act(async () => {
    mockPan.onBegin();
    mockPan.onUpdate({ translationX: 290 });
    mockPan.onDeactivate({ translationX: 290, canceled: true });
    mockPan.onDeactivate({ translationX: 239, canceled: false });
    mockPan.onDeactivate({ translationX: -300, canceled: false });
  });
  expect(playHaptic).toHaveBeenCalledWith('light');
  expect(playHaptic).toHaveBeenCalledWith('selection');
  expect(mockStart).not.toHaveBeenCalled();
  await act(async () => {
    mockPan.onDeactivate({ translationX: 240, canceled: false });
    mockPan.onDeactivate({ translationX: 240, canceled: false });
  });
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(mockStart).toHaveBeenCalledWith({ routeId: 'direct' });
  expect(playHaptic).toHaveBeenLastCalledWith('success');
  expect(router.replace).toHaveBeenCalledWith('/journey');
});

test('an unsuccessful start allows retry through accessible activation', async () => {
  mockStart.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const button = screen.getByRole('button', { name: 'Start ride' });
  await fireEvent(button, 'accessibilityTap');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(playHaptic).toHaveBeenLastCalledWith('warning');
  expect(router.replace).not.toHaveBeenCalled();
  await fireEvent(button, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(router.replace).toHaveBeenCalledWith('/journey');
});

test('the handle follows the finger in range and resists both edges progressively', () => {
  expect(handleOffset(135, 300)).toBe(135);
  expect(handleOffset(-50, 300)).toBeGreaterThan(-3);
  expect(handleOffset(-50, 300)).toBeLessThan(0);
  expect(handleOffset(350, 300)).toBeGreaterThan(300);
  expect(handleOffset(350, 300)).toBeLessThan(303);
  expect(handleOffset(320, 300) - handleOffset(310, 300)).toBeLessThan(handleOffset(310, 300) - 300);
});

test('a grab preserves progress, a tap never starts, and threshold jitter gives just one tick', async () => {
  mockStart.mockResolvedValue(true);
  await act(async () => {
    mockPan.onBegin();
    mockPan.onFinalize();
    mockPan.onBegin();
    mockPan.onUpdate({ translationX: 150 });
    mockPan.onBegin();
    mockPan.onUpdate({ translationX: 90 });
    mockPan.onUpdate({ translationX: 89 });
    mockPan.onUpdate({ translationX: 90 });
  });
  expect(mockStart).not.toHaveBeenCalled();
  expect(jest.mocked(playHaptic).mock.calls.filter(([kind]) => kind === 'selection')).toHaveLength(1);
  await act(async () => {
    mockPan.onDeactivate({ translationX: 90, canceled: false });
    mockPan.onFinalize();
  });
  expect(mockStart).toHaveBeenCalledTimes(1);
});
