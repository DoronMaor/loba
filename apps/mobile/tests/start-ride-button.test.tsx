import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { playHaptic } from '../src/components/selection-feedback';
import { StartRideButton } from '../src/features/planning/start-ride-button';

const mockStart = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('../src/features/journey/active-journey-context', () => ({
  useActiveJourney: () => ({ startJourney: mockStart }),
}));
jest.mock('../src/components/selection-feedback', () => ({ playHaptic: jest.fn() }));

const params = { routeId: 'direct', destinationId: 'home', origin: 'Station' };
const button = () => screen.getByRole('button', { name: 'Start ride' });
beforeEach(() => { jest.clearAllMocks(); });

test('one press starts the selected ride and prevents duplicate requests', async () => {
  let finish!: (started: boolean) => void;
  mockStart.mockReturnValueOnce(new Promise<boolean>(resolve => { finish = resolve; }));
  await render(<StartRideButton params={params} />);
  await fireEvent.press(button());
  expect(mockStart).toHaveBeenCalledWith(params);
  expect(playHaptic).toHaveBeenCalledWith('light');
  expect(button()).toBeDisabled();
  await fireEvent.press(button());
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(router.replace).not.toHaveBeenCalled();
  await act(async () => { finish(true); });
  expect(router.replace).toHaveBeenCalledWith('/journey');
});

test('a failed start announces the error and allows a retry', async () => {
  mockStart.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await render(<StartRideButton params={params} />);
  await fireEvent.press(button());
  expect(screen.getByRole('alert')).toHaveTextContent(/Tap Start ride to retry/);
  expect(router.replace).not.toHaveBeenCalled();
  await fireEvent.press(button());
  expect(mockStart).toHaveBeenCalledTimes(2);
  expect(router.replace).toHaveBeenCalledWith('/journey');
});
