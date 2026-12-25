import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { router } from 'expo-router';
import { HomeScreen } from '../../src/features/home/screens/home-screen';
import { PrivacyScreen, ProfileScreen } from '../../src/features/profile/screens/profile-screen';
import RideHistory from '../../src/app/rides';

import { FloatingNavigation } from '../../src/features/home/components/map-navigation';
import type { OpenFreeMapProps } from '../../src/features/home/lib/open-free-map-config';
import { backendClient } from '../../src/services/api/backend-client';

let mockPath = '/';
let mockFocused = true;
const mockRefocus = new Set<() => void>();
jest.mock('expo-router', () => ({
  usePathname: () => mockPath,
  router: { dismissTo: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => ({}),
  useIsFocused: () => mockFocused, useFocusEffect: (fn: () => void | (() => void)) => require('react').useEffect(() => {
    mockRefocus.add(fn); const cleanup = fn();
    return () => { mockRefocus.delete(fn); cleanup?.(); };
  }, [fn]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
let mockPoint: [number, number] | undefined;
let mockCamera: [number,number] | null | undefined;
let mockStatus: 'locating' | 'denied' | 'unavailable' = 'locating';
const mockMap = jest.fn((_props: OpenFreeMapProps) => null);
jest.mock('../../src/features/home/components/home-map', () => ({ HomeMap: (props: Parameters<typeof mockMap>[0]) => mockMap(props), IllustratedMap: () => null }));
jest.mock('../../src/features/home/hooks/use-device-location', () => ({ useDeviceLocation: () => mockPoint, useLocationIntent: () => jest.fn(), useLocationStatus: () => ({status:mockStatus, cameraHint:mockCamera, retry:jest.fn()}) }));
let mockRide: object = { status: 'idle' };
jest.mock('../../src/features/journey/hooks/active-journey-context', () => ({ useActiveJourney: () => mockRide }));
jest.mock('../../src/features/planning/components/new-ride-sheet', () => ({ NewRideSheet: ({open,onDismiss}:{open:boolean;onDismiss:()=>void}) => open ? require('react').createElement(require('react-native').Text,{onPress:onDismiss},'Close test sheet') : null }));
jest.mock('../../src/components/brand/wordmark', () => ({ BrandBadge: () => null, Wordmark: () => null }));
jest.mock('../../src/animations/splash/splash', () => ({ Splash: ({ onFinish }: { onFinish: () => void }) => {
  require('react').useEffect(onFinish, [onFinish]); return null;
} }));

function ApiQueryProvider({children}:{children:ReactNode}) {
  const [client] = useState(() => new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}}));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

test('Home has one Profile action; Profile opens history and Back falls back to Profile', async () => {
  const home = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  expect(screen.queryByText('My rides')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  expect(router.push).toHaveBeenLastCalledWith('/profile');
  await home.unmount();
  const profile = await render(<ProfileScreen />, {wrapper: ApiQueryProvider});
  await fireEvent.press(screen.getByText('My rides'));
  expect(router.push).toHaveBeenLastCalledWith('/rides');
  await profile.unmount();
  const history = jest.spyOn(require('../../src/services/journey/journey-sessions').journeySessions, 'listHistory').mockResolvedValueOnce([]);
  await render(<RideHistory />, {wrapper: ApiQueryProvider});
  expect(await screen.findByText(/No completed rides yet/)).toBeVisible();
  history.mockRestore();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.replace).toHaveBeenLastCalledWith('/profile');
});

test('Home never mounts a map with sample coordinates while acquiring location', async () => {
  mockPoint = undefined; mockStatus = 'locating'; mockMap.mockClear();
  const home = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  expect(mockMap).not.toHaveBeenCalled();
  expect(screen.queryByText('Finding your location…')).toBeNull();
  expect(screen.queryByText('Sample stations')).toBeNull();
  mockCamera = [34.72,32.03];
  await home.rerender(<HomeScreen />);
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({center:mockCamera, userLocation:undefined, stops:undefined});
  mockStatus = 'denied';
  await home.rerender(<HomeScreen />);
  expect(screen.getByLabelText('Enable location')).toBeTruthy();
  const {israelCenter} = require('../../src/features/home/lib/initial-camera');
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({center:israelCenter,userLocation:undefined, stops:undefined});
  expect(mockMap.mock.lastCall?.[0].zoom).toBeLessThan(9);
  mockCamera = null; mockStatus = 'unavailable';
  await home.rerender(<HomeScreen />);
  expect(screen.getByLabelText('Center map')).toBeTruthy();
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({center:israelCenter,userLocation:undefined});
  mockPoint = [35.21,31.78];
  await home.rerender(<HomeScreen />);
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({center:mockPoint, userLocation:mockPoint, stops:undefined, zoom:15});
  mockPoint = undefined; mockCamera = undefined; mockStatus = 'locating';
  await home.unmount();
});

test('the location button zooms to nearby stops even when a fix arrives after tapping', async () => {
  mockPoint = undefined;
  mockCamera = [34.72, 32.03];
  mockStatus = 'locating';
  const home = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  try {
    await fireEvent.press(screen.getByRole('button', {name: 'Center map'}));
    mockPoint = [35.21, 31.78];
    await home.rerender(<HomeScreen />);
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({center: mockPoint, zoom: 15});
    await fireEvent.press(screen.getByRole('button', {name: 'Center on your location'}));
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({center: mockPoint, zoom: 15, recenterKey: 2});
  } finally {
    await home.unmount();
    mockPoint = undefined;
    mockCamera = undefined;
  }
});

test('returning to Home keeps its settled camera until the rider recenters', async () => {
  mockPoint = [34.72, 32.03];
  mockStatus = 'locating';
  const home = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  const center: [number, number] = [34.81, 32.09];
  try {
    const map = mockMap.mock.lastCall?.[0];
    expect(map?.zoom).toBe(15);
    await act(() => map?.onViewportSettled?.([34.74, 32.01, 34.88, 32.17], 10.8, center));

    mockFocused = false;
    mockPoint = undefined;
    await home.rerender(<HomeScreen />);
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({center, zoom: 10.8, paused: true});

    mockFocused = true;
    await home.rerender(<HomeScreen />);
    mockPoint = [34.73, 32.04];
    await home.rerender(<HomeScreen />);
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({
      center, zoom: 10.8, paused: false, cameraMode: 'explore', userLocation: mockPoint,
    });

    await fireEvent.press(screen.getByRole('button', {name: 'Center on your location'}));
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({center: mockPoint, zoom: 15, cameraMode: 'follow'});
  } finally {
    await home.unmount();
    mockFocused = true;
    mockPoint = undefined;
  }
});

test('a rotated map uses the location control to point north', async () => {
  mockPoint = [34.72, 32.03];
  const home = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  try {
    await act(() => mockMap.mock.lastCall?.[0].onMapRotated?.(true));
    expect(screen.queryByRole('button', {name:'Center on your location'})).toBeNull();
    await fireEvent.press(screen.getByRole('button', {name:'Point map north'}));
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({northResetKey:1, recenterKey:0});
    await act(() => mockMap.mock.lastCall?.[0].onMapRotated?.(false));
    expect(screen.getByRole('button', {name:'Center on your location'})).toBeTruthy();
  } finally {
    await home.unmount();
    mockPoint = undefined;
  }
});

test('Home puts GTFS train and light rail stops under their own filters', async () => {
  mockPoint = [34.8,32.1];
  const fetch = jest.spyOn(backendClient, 'fetchStops').mockResolvedValue([
    {id:'bus', name:'Bus stop', lat:32.1, lon:34.8, mode:'bus'},
    {id:'rail', name:'Train station', lat:32.101, lon:34.801, mode:'rail'},
    {id:'tram', name:'Light rail stop', lat:32.102, lon:34.802, mode:'light_rail'},
  ]);
  const home = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  try {
    await act(() => mockMap.mock.lastCall?.[0].onViewportSettled?.([34.79,32.09,34.81,32.11], 15, [34.8,32.1]));
    const stops = () => mockMap.mock.lastCall?.[0].stops?.map(({id, stationMode}) => ({id, stationMode}));
    await waitFor(() => expect(stops()).toEqual([
      {id:'bus', stationMode:'bus'}, {id:'rail', stationMode:'train'}, {id:'tram', stationMode:'lightRail'},
    ]));
    for (const [label, id, stationMode] of [['Train','rail','train'], ['Light rail','tram','lightRail']]) {
      await fireEvent.press(screen.getByRole('button', {name:'Station filters'}));
      await fireEvent.press(screen.getByText(label));
      expect(stops()).toEqual([{id, stationMode}]);
    }
  } finally {
    await home.unmount();
    mockPoint = undefined;
    fetch.mockRestore();
  }
});

test('privacy stays disabled until initial load and does not report failed opt-in as enabled', async () => {
  const { PrivacyScreen } = require('../../src/features/profile/screens/profile-screen');
  const { profileApi } = require('../../src/features/profile/api/profile');
  const { act } = require('@testing-library/react-native');
  let resolve!: (value: unknown) => void;
  const read = jest.spyOn(profileApi,'getProfile').mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const write = jest.spyOn(profileApi,'setLearning').mockRejectedValueOnce(new Error('offline'));
  await render(<PrivacyScreen />, { wrapper: ApiQueryProvider });
  expect(screen.getByLabelText('Personalized learning')).toBeDisabled();
  await act(async () => resolve({favoriteLines:[],favoriteStations:[],learning:false,walkingPace:null}));
  await screen.findByText('Disabled');
  await fireEvent(screen.getByLabelText('Personalized learning'),'valueChange',true);
  expect(screen.getByText('Disabled')).toBeTruthy();
  const failedRow=await screen.findByText(/Could not save changes/);
  expect(failedRow).toHaveStyle({color:require('@/theme/index').colors.surface});
  write.mockResolvedValueOnce({favoriteLines:[],favoriteStations:[],learning:true,walkingPace:null});
  await fireEvent.press(failedRow);
  expect(write).toHaveBeenCalledTimes(2);
  expect(await screen.findByText('Enabled')).toBeTruthy();
  expect(screen.getByText(/does not learn your walking pace/)).toBeVisible();
  read.mockRestore(); write.mockRestore();
});

test('active ride shows timing and opens the itinerary from the bottom bar', async () => {
  const { getJourneyPreview } = require('../../src/services/journey/journey');
  const journey = await getJourneyPreview('home', 'recommended');
  mockRide = { status: 'active', source: 'simulated', journey, currentStepIndex: 0,
    remainingMinutes: 18, feedStatus: 'simulated' };
  try {
    await render(<HomeScreen />, {wrapper: ApiQueryProvider});
    await fireEvent.press(screen.getByRole('button', {name: 'Itinerary'}));
    expect(screen.getByTestId('journey-itinerary')).toBeVisible();
    await fireEvent.press(screen.getByTestId('ride-itinerary-backdrop'));
    expect(screen.queryByTestId('journey-itinerary')).toBeNull();
    expect(screen.getByTestId('ride-details-toolbar')).toBeVisible();
    expect(screen.getByText('Planned arrival')).toBeVisible();
    expect(screen.queryByTestId('ride-sim-controls')).toBeNull();
    await fireEvent.press(screen.getByRole('button', {name: 'Simulation controls'}));
    expect(screen.getByTestId('ride-sim-controls')).toBeVisible();
    expect(screen.queryByTestId('journey-itinerary')).toBeNull();
  } finally {
    mockRide = { status: 'idle' };
  }
});

test('New Ride pauses the retained Home map and closing restores it with the current fix', async () => {
  mockPoint = [34.7,32]; mockRide = {status:'idle'};
  const view = await render(<HomeScreen />, {wrapper: ApiQueryProvider});
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({paused:false});
  await fireEvent.press(screen.getByTestId('home-new-ride'));
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({paused:true});
  mockPoint = [34.701,32];
  await fireEvent.press(screen.getByText('Close test sheet'));
  expect(mockMap.mock.lastCall?.[0]).toMatchObject({paused:false,userLocation:mockPoint});
  await view.unmount(); mockPoint = undefined;
});

test('Privacy Back pops its actual caller or falls back to Profile on a direct link', async () => {
  await render(<PrivacyScreen />, { wrapper: ApiQueryProvider });
  jest.mocked(router.back).mockClear();
  jest.mocked(router.replace).mockClear();
  jest.mocked(router.canGoBack).mockReturnValue(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.back).toHaveBeenCalled();
  jest.mocked(router.canGoBack).mockReturnValue(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.replace).toHaveBeenLastCalledWith('/profile');
});

test('Profile pushes each child, including the selected favorite line', async () => {
  const { profileApi } = require('../../src/features/profile/api/profile');
  const read = jest.spyOn(profileApi, 'getProfile').mockResolvedValueOnce({
    favoriteLines: ['51'], favoriteStations: [], learning: false, walkingPace: null,
  });
  try {
    await render(<ProfileScreen />, {wrapper: ApiQueryProvider});
    for (const [label, path] of [
      ['My rides', '/rides'], ['Privacy & data', '/profile/privacy'], ['Font licenses', '/profile/font-licenses'],
    ]) {
      await fireEvent.press(screen.getByText(label));
      expect(router.push).toHaveBeenLastCalledWith(path);
    }
    await fireEvent.press(await screen.findByText('51'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/lines/[id]', params: { id: '51' } });
  } finally { read.mockRestore(); }
});


test('opening Profile and returning from a child reuse the startup saved-place read', async () => {
  const { savedPlacesQuery } = require('../../src/services/places/saved-places-query');
  const { placesClient } = require('../../src/services/places/places-client');
  const client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  const reads = jest.spyOn(placesClient, 'getSavedPlaces').mockResolvedValue({home:{id:'h',name:'Saved home'}});
  try {
    await client.prefetchQuery(savedPlacesQuery);
    const view = await render(<QueryClientProvider client={client}><ProfileScreen /></QueryClientProvider>);
    expect(screen.getByText('Saved home')).toBeTruthy();
    await act(async () => { for (const focus of mockRefocus) focus(); });
    expect(reads).toHaveBeenCalledTimes(1);
    // The planner publishes a new place to this same query before returning.
    await act(async () => { client.setQueryData(savedPlacesQuery.queryKey, {home:{id:'h2',name:'Updated home'}}); });
    expect(await screen.findByText('Updated home')).toBeTruthy();
    await view.unmount();
  } finally { reads.mockRestore(); client.clear(); }
});

test('missing favorite records keep their identity without opening a dead detail screen', async () => {
  const { profileApi } = require('../../src/features/profile/api/profile');
  const read = jest.spyOn(profileApi, 'getProfile').mockResolvedValueOnce({
    favoriteLines: ['retired-line'], favoriteStations: ['retired-stop'], learning:false, walkingPace:null,
  });
  try {
    await render(<ProfileScreen />, {wrapper: ApiQueryProvider});
    expect(await screen.findByText('retired-line')).toBeVisible();
    expect(screen.getByText('retired-stop')).toBeVisible();
    expect(screen.getAllByText('Not in the current catalog')).toHaveLength(2);
    expect(screen.queryByRole('button', {name:/retired-line|retired-stop/})).toBeNull();
  } finally { read.mockRestore(); }
});

test('Profile switches both languages without leaving preferences', async () => {
  const app = await render(<ProfileScreen />, {wrapper: ApiQueryProvider});
  await fireEvent.press(screen.getByRole('radio', {name: 'עברית'}));
  expect(screen.getByText('העדפות')).toBeVisible();
  expect(screen.getByRole('radio', {name: 'עברית', checked: true})).toBeVisible();
  await fireEvent.press(screen.getByRole('radio', {name: 'English'}));
  expect(screen.getByText('Preferences')).toBeVisible();
  await app.unmount();
});

test('Search keeps the active ride bar and returns to the ride from its center action', async () => {
  const { getJourneyPreview } = require('../../src/services/journey/journey');
  const journey = await getJourneyPreview('home', 'recommended');
  mockRide = { status: 'active', journey, currentStepIndex: 0, remainingMinutes: 18, feedStatus: 'live' };
  const tree = () => <FloatingNavigation><HomeScreen /></FloatingNavigation>;
  try {
    const app = await render(tree(), {wrapper: ApiQueryProvider});
    await fireEvent.press(screen.getByRole('button', {name: 'Search'}));
    expect(router.push).toHaveBeenLastCalledWith('/search');
    mockPath = '/search';
    await app.rerender(tree());
    expect(screen.getByTestId('home-active-ride')).toBeVisible();
    expect(screen.getByRole('button', {name: 'End ride'})).toBeVisible();
    expect(screen.queryByTestId('home-new-ride')).toBeNull();
    expect(screen.getByRole('button', {name: 'Search', selected: true})).toBeVisible();
    await fireEvent.press(screen.getByTestId('home-active-ride'));
    expect(router.dismissTo).toHaveBeenLastCalledWith('/');
    mockPath = '/';
    await app.rerender(tree());
    expect(screen.queryByTestId('journey-itinerary')).toBeNull();
    await app.unmount();
  } finally {
    mockPath = '/';
    mockRide = { status: 'idle' };
  }
});

test('End ride waits for explicit confirmation', async () => {
  const { getJourneyPreview } = require('../../src/services/journey/journey');
  const endJourney = jest.fn();
  mockRide = { status: 'active', journey: await getJourneyPreview('home', 'recommended'),
    currentStepIndex: 0, remainingMinutes: 18, feedStatus: 'scheduled', endJourney };
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    await render(<HomeScreen />, {wrapper: ApiQueryProvider});
    await fireEvent.press(screen.getByRole('button', {name: 'End ride'}));
    const [, , buttons] = alert.mock.calls[0];
    expect(buttons?.[0]).toMatchObject({text: 'Cancel', style: 'cancel'});
    expect(endJourney).not.toHaveBeenCalled();
    buttons?.[1].onPress?.();
    expect(endJourney).toHaveBeenCalledTimes(1);
  } finally {
    alert.mockRestore();
    mockRide = { status: 'idle' };
  }
});
