import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { playHaptic } from '../../src/components/ui/selection-feedback';
import { StartRideButton } from '../../src/features/planning/components/start-ride-button';

jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));

const mockStart = jest.fn();
const mockState = jest.fn();
const mockDispatch = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, useNavigation: () => ({ getState: mockState, dispatch: mockDispatch }) }));
jest.mock('../../src/features/journey/hooks/active-journey-context', () => ({
  useActiveJourneyActions: () => ({ startJourney: mockStart }),
}));
jest.mock('../../src/components/ui/selection-feedback', () => ({ playHaptic: jest.fn() }));

const params = { routeId: 'direct', destinationId: 'home', origin: 'Station' };
const button = () => screen.getByRole('button', { name: 'Start ride' });
beforeEach(() => { jest.clearAllMocks(); mockState.mockReset(); });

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
  expect(playHaptic).toHaveBeenCalledWith('success');
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('a failed start announces the error and allows a retry', async () => {
  mockStart.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await render(<StartRideButton params={params} />);
  await fireEvent.press(button());
  expect(playHaptic).toHaveBeenCalledWith('error');
  expect(screen.getByRole('alert')).toHaveTextContent(/Tap Start ride to retry/);
  expect(router.replace).not.toHaveBeenCalled();
  await fireEvent.press(button());
  expect(mockStart).toHaveBeenCalledTimes(2);
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('committing a quoted ride replaces its entire planning tail without rebuilding the actual caller', async () => {
  mockStart.mockResolvedValue(true);
  const home = { name:'index', key:'existing-home-map', params:{ retained:true } };
  const metadata = {key:'stack-key',routeNames:['index','plan','plan/results','plan/details'],routeKeySeq:4,stale:false};
  mockState.mockReturnValue({...metadata,index:3, routes:[home,{name:'plan'},{name:'plan/results'},{name:'plan/details'}]});
  await render(<StartRideButton params={params}/>);
  await fireEvent.press(button());
  expect(mockDispatch).toHaveBeenCalledWith({type:'RESET',payload:{...metadata,index:0,routes:[home]}});
  expect(router.replace).not.toHaveBeenCalled();
});
