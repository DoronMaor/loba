import { fireEvent, render, screen } from '@testing-library/react-native';
import { FoldRideAlert } from '../../src/features/journey/components/fold-ride-alert';

jest.mock('../../src/animations/use-morph', () => ({ useMorph: () => ({}) }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('../../src/components/ui/selection-feedback', () => ({ playHaptic: jest.fn() }));

const rerouteAlert = {
  title: 'Bus 51 delayed 8 min',
  detail: 'Heavy traffic near Herzl St.',
  action: 'Switch to Bus 404 for a faster transfer.',
  rerouteLine: '404',
  color: '#d97706',
};

const infoAlert = {
  title: 'Platform change',
  detail: 'Departing from platform 3 instead of 2.',
  action: 'Follow signs to platform 3.',
  color: '#d97706',
};

test('service alert starts as a compact update button, expands on press, and supports dismissal from outside or X', async () => {
  const onAcknowledge = jest.fn();
  await render(<FoldRideAlert alert={infoAlert} onAcknowledge={onAcknowledge} />);
  expect(screen.getByTestId('ride-alert-trigger')).toBeVisible();
  expect(screen.queryByTestId('ride-alert-card')).toBeNull();

  await fireEvent.press(screen.getByTestId('ride-alert-trigger'));
  expect(screen.getByTestId('ride-alert-card')).toBeVisible();
  expect(screen.getByText('Platform change')).toBeVisible();
  expect(screen.getByText('Follow signs to platform 3.')).toBeVisible();

  await fireEvent.press(screen.getByTestId('ride-alert-backdrop'));
  expect(screen.getByTestId('ride-alert-trigger')).toBeVisible();
  expect(onAcknowledge).toHaveBeenNthCalledWith(1, false);

  await fireEvent.press(screen.getByTestId('ride-alert-trigger'));
  await fireEvent.press(screen.getByLabelText('Close alert'));
  expect(onAcknowledge).toHaveBeenNthCalledWith(2, false);
});

test('expanded reroute alert lets the rider apply the suggested line or keep the original route', async () => {
  const onAcknowledge = jest.fn();
  await render(<FoldRideAlert alert={rerouteAlert} onAcknowledge={onAcknowledge} />);
  await fireEvent.press(screen.getByTestId('ride-alert-trigger'));
  await fireEvent.press(screen.getByRole('button', { name: /Use line.*404/ }));
  expect(onAcknowledge).toHaveBeenCalledWith(true);

  await fireEvent.press(screen.getByTestId('ride-alert-trigger'));
  await fireEvent.press(screen.getByText('Keep original route'));
  expect(onAcknowledge).toHaveBeenCalledWith(false);
});

test('closing a reroute alert preserves the pending route decision', async () => {
  const onAcknowledge = jest.fn();
  await render(<FoldRideAlert alert={rerouteAlert} onAcknowledge={onAcknowledge} />);
  await fireEvent.press(screen.getByTestId('ride-alert-trigger'));
  await fireEvent.press(screen.getByTestId('ride-alert-backdrop'));
  expect(screen.getByTestId('ride-alert-trigger')).toBeVisible();
  expect(onAcknowledge).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('ride-alert-trigger'));
  await fireEvent.press(screen.getByLabelText('Close alert'));
  expect(onAcknowledge).not.toHaveBeenCalled();
});
