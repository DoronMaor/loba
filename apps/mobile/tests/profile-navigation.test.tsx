import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { HomeScreen } from '../src/features/home/home-screen';
import { ProfileScreen } from '../src/features/profile/profile-screen';
import RideHistory from '../src/app/rides';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));
jest.mock('react-native-reanimated', () => require('./motion-mock'));
let mockPoint: [number, number] | undefined;
let mockStatus: 'locating' | 'denied' | 'unavailable' = 'locating';
const mockMap = jest.fn((_props: {center?: [number,number]; stops?: unknown}) => null);
jest.mock('../src/features/home/home-map', () => ({ HomeMap: (props: Parameters<typeof mockMap>[0]) => mockMap(props) }));
jest.mock('../src/features/home/use-device-location', () => ({ useDeviceLocation: () => mockPoint, useLocationStatus: () => ({status:mockStatus, retry:jest.fn()}) }));
jest.mock('../src/features/journey/active-journey-context', () => ({ useActiveJourney: () => ({ status: 'idle' }) }));
jest.mock('../src/features/planning/new-ride-sheet', () => ({ NewRideSheet: () => null }));
jest.mock('../src/components/brand/wordmark', () => ({ BrandBadge: () => null }));
jest.mock('../src/animations/splash/splash', () => ({ Splash: ({ onFinish }: { onFinish: () => void }) => {
  require('react').useEffect(onFinish, [onFinish]); return null;
} }));

test('Home has one Profile action; Profile opens history and Back falls back to Profile', async () => {
  const home = await render(<HomeScreen />);
  expect(screen.queryByText('My rides')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  expect(router.push).toHaveBeenLastCalledWith('/profile');
  await home.unmount();
  const profile = await render(<ProfileScreen />);
  await fireEvent.press(screen.getByText('My rides'));
  expect(router.push).toHaveBeenLastCalledWith('/rides');
  await profile.unmount();
  await render(<RideHistory />);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.replace).toHaveBeenLastCalledWith('/profile');
});

test('Home never mounts a map with sample coordinates while acquiring location', async () => {
  mockPoint = undefined; mockStatus = 'locating'; mockMap.mockClear();
  const home = await render(<HomeScreen />);
  expect(mockMap).not.toHaveBeenCalled();
  expect(screen.getByText('Finding your location…')).toBeTruthy();
  expect(screen.queryByText('Sample stations')).toBeNull();
  mockStatus = 'denied';
  await home.rerender(<HomeScreen />);
  expect(screen.getByText('Location is off')).toBeTruthy();
  expect(screen.getByText('Open settings')).toBeTruthy();
  expect(mockMap).not.toHaveBeenCalled();
  mockStatus = 'unavailable';
  await home.rerender(<HomeScreen />);
  expect(screen.getByText('Try again')).toBeTruthy();
  expect(mockMap).not.toHaveBeenCalled();
  mockPoint = [35.21,31.78];
  await home.rerender(<HomeScreen />);
  expect(mockMap.mock.calls[0][0]).toMatchObject({center:mockPoint, userLocation:mockPoint, neutralFallback:true});
  expect(mockMap.mock.calls[0][0].stops).toBeUndefined();
  mockPoint = undefined; mockStatus = 'locating';
  await home.unmount();
});
