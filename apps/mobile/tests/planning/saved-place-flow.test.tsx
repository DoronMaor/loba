import { AccessibilityInfo } from 'react-native';
import { MotionPreferences } from '@/animations/motion-preferences';
jest.mock('@/lib/geo/reverse-address', () => ({ reverseAddress: jest.fn(async () => '10 Example Street, Jerusalem') }));
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { mockApi } from '@/services/demo/mock-api';
import { colors } from '@/theme/index';
import { createSavedPlaceStore } from '@/services/places/saved-place-store';
import { PlanningScreen } from '@/features/planning/screens/planning-screen';
import SavedPlaceRoute from '@/app/profile/place';
import { savedPlacesQuery } from '@/services/places/saved-places-query';

jest.mock('@/features/planning/components/time-wheel',()=>jest.requireActual('../../src/features/planning/components/time-wheel.tsx'));
jest.mock('@/features/planning/components/planning-sheet',()=>jest.requireActual('../../src/features/planning/components/planning-sheet.tsx'));
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react');
  const { View } = require('react-native');
  const BottomSheet = React.forwardRef(({ children }: { children: React.ReactNode }, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ close: jest.fn() }));
    return React.createElement(View, null, children);
  });
  return { __esModule: true, default: BottomSheet, BottomSheetBackdrop: View };
});
jest.mock('@/features/home/components/open-free-map', () => ({
  OpenFreeMap: (props: any) => require('react').createElement(require('react-native').View, { testID: 'map-camera', ...props }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({slot: 'work'}),
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('@/features/planning/lib/planning-sheet-controls', () =>
  ({ SheetScroll: require('react-native').ScrollView, SheetInput: require('react-native').TextInput }));
jest.mock('@/features/planning/components/route-map-preview', () => ({ RouteMapPreview: () => null }));
jest.mock('@/components/ui/selection-feedback', () => ({ confirmSelection: () => {}, playHaptic: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

async function setup(children = <PlanningScreen />) {
  const places = await mockApi.searchPlaces('');
  const store = createSavedPlaceStore(places, { read: async () => null, write: async () => {} });
  jest.spyOn(mockApi, 'getSavedPlaces').mockImplementation(store.get);
  jest.spyOn(mockApi, 'setSavedPlace').mockImplementation(store.set);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const view = await render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
  await screen.findAllByRole('button', { name: /Set Home/ });
  return view;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));

afterEach(() => { jest.restoreAllMocks(); jest.clearAllMocks(); });

jest.mock('expo-location', () => ({
  Accuracy: { High: 4, Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({granted: false})),
  requestForegroundPermissionsAsync: jest.fn(async () => ({granted: true})),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => ({coords: {longitude: 35.02, latitude: 32.05}})),
}));

test('Profile saves the current position as a fixed Work pin even without an address', async () => {
  const store = createSavedPlaceStore([], {read: async () => null, write: async () => {}});
  jest.spyOn(mockApi, 'getSavedPlaces').mockImplementation(store.get);
  jest.spyOn(mockApi, 'setSavedPlace').mockImplementation(store.set);
  jest.spyOn(mockApi, 'resolveMapPoint').mockRejectedValue(new Error('offline'));
  const client = new QueryClient();
  const view = await render(<QueryClientProvider client={client}><SavedPlaceRoute /></QueryClientProvider>);
  await press('Current location');
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect((await store.get()).work).toMatchObject({id: expect.stringMatching(/^pin-/), coordinates: [35.02,32.05]});
  await view.unmount();
  client.clear();
});

test('Home setup keeps map selection available after location permission is denied', async () => {
  require('expo-location').requestForegroundPermissionsAsync.mockResolvedValueOnce({granted: false});
  await setup();
  await press('Set Home for starting point');
  await press('Current location');
  expect(await screen.findByText(/Check permissions/)).toBeVisible();
  expect(button('Choose on map')).toBeEnabled();
  expect(mockApi.setSavedPlace).not.toHaveBeenCalled();
});

test('leaving Home setup cancels a pending location save', async () => {
  let finish!: (value: unknown) => void;
  const gps = require('expo-location');
  gps.getCurrentPositionAsync.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await setup();
  await press('Set Home for starting point');
  await press('Current location');
  await waitFor(() => expect(gps.getCurrentPositionAsync).toHaveBeenCalled());
  await press('Back');
  await act(async () => finish({coords: {longitude: 35.02, latitude: 32.05}}));
  expect(mockApi.setSavedPlace).not.toHaveBeenCalled();
});

test('Profile reuses a live fix without waiting on GPS or reverse geocoding', async () => {
  const gps = require('expo-location');
  jest.spyOn(require('@/features/home/hooks/use-device-location'), 'useDeviceLocation').mockReturnValue([35.03, 32.06]);
  let resolveAddress!: (value: unknown) => void;
  jest.spyOn(mockApi, 'resolveMapPoint').mockReturnValueOnce(new Promise(resolve => { resolveAddress = resolve; }));
  const store = createSavedPlaceStore([], {read: async () => null, write: async () => {}});
  jest.spyOn(mockApi, 'getSavedPlaces').mockImplementation(store.get);
  jest.spyOn(mockApi, 'setSavedPlace').mockImplementation(store.set);
  const client = new QueryClient();
  const view = await render(<QueryClientProvider client={client}><SavedPlaceRoute /></QueryClientProvider>);
  await press('Current location');
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect(gps.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect((await store.get()).work).toMatchObject({ coordinates: [35.03, 32.06], name: 'Saved location' });
  await act(async () => resolveAddress({ id: 'pin-resolved', name: '10 Example Street, Jerusalem', detail: '', coordinates: [35.03, 32.06] }));
  await waitFor(async () => expect((await store.get()).work?.name).toBe('10 Example Street, Jerusalem'));
  await view.unmount();
  client.clear();
});

test('saveCurrentLocation prefers getForegroundPermissionsAsync and balanced accuracy on cache miss', async () => {
  const gps = require('expo-location');
  gps.getForegroundPermissionsAsync.mockResolvedValueOnce({ granted: true });
  gps.getLastKnownPositionAsync.mockResolvedValueOnce(null);
  const store = createSavedPlaceStore([], {read: async () => null, write: async () => {}});
  jest.spyOn(mockApi, 'getSavedPlaces').mockImplementation(store.get);
  jest.spyOn(mockApi, 'setSavedPlace').mockImplementation(store.set);
  jest.spyOn(mockApi, 'resolveMapPoint').mockRejectedValue(new Error('offline'));
  const client = new QueryClient();
  const view = await render(<QueryClientProvider client={client}><SavedPlaceRoute /></QueryClientProvider>);
  await press('Current location');
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect(gps.getForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(gps.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(gps.getCurrentPositionAsync).toHaveBeenCalledWith(expect.objectContaining({ accuracy: 3, mayShowUserSettingsDialog: false }));
  await view.unmount();
  client.clear();
});

test('Profile edits Work in the endpoint picker and publishes the replacement without opening a ride', async () => {
  const places = await mockApi.searchPlaces('');
  const store = createSavedPlaceStore(places, {read: async () => null, write: async () => {}});
  const old = places.find(place => place.name !== 'Weizmann Institute')!;
  await store.set('work', old.id);
  jest.spyOn(mockApi, 'getSavedPlaces').mockImplementation(store.get);
  const save = jest.spyOn(mockApi, 'setSavedPlace').mockImplementation(store.set);
  const client = new QueryClient();
  await client.prefetchQuery(savedPlacesQuery);
  const view = await render(<QueryClientProvider client={client}><SavedPlaceRoute /></QueryClientProvider>);
  expect(screen.getByRole('header', {name: 'Set Work'})).toBeVisible();
  await press('Choose on map');
  await press('Back');
  expect(save).not.toHaveBeenCalled();
  expect(router.back).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Search for a place to save as Work'), 'Weizmann');
  await fireEvent.press(await screen.findByText('Weizmann Institute'));
  expect(client.getQueryData(savedPlacesQuery.queryKey)?.work?.name).toBe('Weizmann Institute');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.push).not.toHaveBeenCalled();
  await view.unmount();
  client.clear();
});

test('New Ride shows dashed unset icons; From search saves the actual Home and To map saves Work', async () => {
  await setup();
  expect(screen.queryByTestId('origin-home')).toBeNull();
  expect(screen.queryByTestId('destination-work')).toBeNull();
  for (const field of ['origin', 'destination']) {
    expect(screen.getByTestId(`new-ride-${field}-group`)).toHaveStyle({ gap: 4 });
    for (const slot of ['home', 'work']) {
      const id = `${field}-unset-${slot}`;
      const placeholder = screen.getByTestId(id);
      expect(placeholder).toHaveStyle({ width: 32, height: 44, justifyContent: 'flex-start', paddingTop: 2 });
      expect(screen.getByTestId(id + '-surface')).toHaveStyle({ width: 28, height: 28, borderRadius: 14, borderStyle: 'dashed' });
      expect(placeholder).not.toHaveTextContent(/Home|Work/);
    }
  }
  expect(button('Find routes')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('new-ride-origin'));
  expect(button('Current location')).toBeVisible();
  expect(button('Set Work')).toBeVisible();
  await press('Set Home');
  expect(screen.getByRole('header', { name: 'Set Home' })).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText('Search for a place to save as Home'), 'Weizmann');
  await fireEvent.press(await screen.findByText('Weizmann Institute'));
  expect(screen.getByTestId('new-ride-origin')).toHaveTextContent(/Weizmann Institute$/);
  expect(screen.getByTestId('origin-home')).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
  expect(screen.getByTestId('origin-home')).toHaveTextContent('Home');
  expect(screen.getByTestId('destination-home')).toHaveStyle({ width: 32, height: 44, minHeight: 44, justifyContent: 'flex-start', paddingTop: 2 });
  expect(screen.getByTestId('destination-home-surface')).toHaveStyle({ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.bg, borderColor: colors.surfaceMuted });
  const selectedSurface = screen.getByTestId('origin-home-surface');
  expect(selectedSurface).toHaveStyle({ backgroundColor: colors.dark, borderRadius: 14 });
  expect(selectedSurface).toHaveStyle({ minHeight: 28 });
  expect(button('Find routes')).toBeDisabled();

  expect(button(/Use Home for destination/)).toBeVisible();
  await press('Set Work for destination');
  await press('Choose on map');
  expect(button('Save Work')).toBeDisabled();
  await fireEvent(screen.getByTestId('map-camera'), 'pickerCenter', [34.8081,31.9114]);
  await screen.findByText('Mada St. 10');
  expect(button('Save Work')).toBeEnabled();
  await press('Save Work');
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Mada St. 10$/);
  expect(screen.getByTestId('destination-work')).toHaveTextContent('Work');
  await press('Find routes');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/plan/results',
    params: expect.objectContaining({ origin: 'Weizmann Institute', originId: 'sarona', destinationId: 'haarbaa' }),
  });
  await press(/Use Work for starting point/);
  expect(screen.getByTestId('new-ride-origin')).toHaveTextContent(/Mada St. 10$/);
  await press(/Use Home for destination/);
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Weizmann Institute$/);
});

test('backing out of setup from a To picker does not save or clear the selected trip', async () => {
  await setup();
  await fireEvent.press(screen.getByTestId('new-ride-destination'));
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  await fireEvent.press(screen.getByTestId('new-ride-destination'));
  await press('Set Work');
  await press('Choose on map');
  await press('Back');
  expect(screen.getByRole('header', { name: 'Set Work' })).toBeVisible();
  await press('Back');
  expect(button('Set Work')).toBeVisible();
  await press('Back');
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Rehovot Mall$/);
  expect(screen.queryByTestId('destination-work')).toBeNull();
  expect(screen.getByTestId('destination-unset-work')).toBeVisible();
  expect(mockApi.setSavedPlace).not.toHaveBeenCalled();
  expect(button('Find routes')).toBeEnabled();
});

test('results’ external picker cancels setup first, then navigates back without selecting', async () => {
  const onBack = jest.fn();
  const onChoose = jest.fn();
  await setup(<PlanningScreen picker={{ field: 'origin', selectedId: 'azrieli', onBack, onChoose }} />);
  await press('Set Home');
  await press('Back');
  expect(onBack).not.toHaveBeenCalled();
  await press('Back');
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(onChoose).not.toHaveBeenCalled();
  expect(mockApi.setSavedPlace).not.toHaveBeenCalled();
});

test('back from a dashed icon on the New Ride form returns to that form without saving', async () => {
  await setup();
  await press('Set Home for starting point');
  expect(screen.getByRole('header', { name: 'Set Home' })).toBeVisible();
  await press('Back');
  expect(screen.getByRole('header', { name: 'New ride' })).toBeVisible();
  expect(button('Set Home for starting point')).toBeVisible();
  expect(mockApi.setSavedPlace).not.toHaveBeenCalled();
  expect(button('Find routes')).toBeDisabled();
});

test('cold hydration never announces unset, and reopening paints cached shortcuts immediately', async () => {
  const place = (await mockApi.searchPlaces('Weizmann'))[0];
  let resolve!: (value: { home: typeof place }) => void;
  const read = jest.spyOn(mockApi, 'getSavedPlaces').mockImplementation(() => new Promise(done => { resolve = done; }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const mount = () => render(<QueryClientProvider client={client}><PlanningScreen /></QueryClientProvider>);
  const view = await mount();
  expect(screen.queryByTestId('origin-unset-home')).toBeNull();
  expect(screen.queryByTestId('origin-unset-work')).toBeNull();
  await act(async () => resolve({ home: place }));
  expect(await screen.findByTestId('origin-home')).toBeVisible();
  expect(screen.getByTestId('origin-unset-work')).toBeVisible();
  await view.unmount();
  await mount();
  expect(screen.getByTestId('origin-home')).toBeVisible();
  expect(read).toHaveBeenCalledTimes(1);
});

test.each(['origin', 'destination'] as const)('confirms only the settled coordinate for %s', async field => {
  const onChoose = jest.fn();
  await setup(<PlanningScreen picker={{field, onChoose, onBack: jest.fn()}} />);
  await press('Choose on map');
  const map = screen.getByTestId('map-camera');
  const label = field === 'origin' ? 'Set starting point' : 'Set destination';
  expect(button(label)).toBeDisabled();
  await fireEvent(map, 'pickerCenter', [35, 32]);
  await fireEvent(map, 'pickerCenter', undefined);
  expect(button(label)).toBeDisabled();
  await fireEvent(map, 'pickerCenter', [35.02, 32.05]);
  await screen.findByText('10 Example Street, Jerusalem');
  await press(label);
  expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({coordinates:[35.02,32.05]}));
  const pin = onChoose.mock.calls[0][0];
  expect((await mockApi.planTrip(pin.id)).destination.coordinates).toEqual([35.02,32.05]);
});

test('an explicitly saved arbitrary pin survives store hydration with its exact point', async () => {
  let data: string | null = null;
  const storage = {read: async () => data, write: async (next: string) => { data = next; }};
  const point: [number, number] = [35.21345,31.77354];
  const pin = (await mockApi.resolveMapPoint(point))!;
  await createSavedPlaceStore([], storage).set('home', pin.id);
  expect((await createSavedPlaceStore([], storage).get()).home).toEqual(pin);
  expect(await mockApi.resolveMapPoint([35,91])).toBeUndefined();
});

test('an unavailable address stays unselected and manual search remains available', async () => {
  const geocoder = jest.spyOn(mockApi, 'resolveMapPoint').mockRejectedValue(new Error('offline'));
  const onChoose = jest.fn();
  await setup(<PlanningScreen picker={{field:'destination', onChoose, onBack:jest.fn()}} />);
  await press('Choose on map');
  await fireEvent(screen.getByTestId('map-camera'), 'pickerCenter', [35,32]);
  await screen.findByText('No address found. Move the pin or search by name.');
  expect(button('Set destination')).toBeDisabled();
  await press('Retry address lookup');
  await screen.findByText('No address found. Move the pin or search by name.');
  expect(geocoder).toHaveBeenCalledTimes(2);
  await press('Search by name');
  expect(screen.getByPlaceholderText('Place, address or stop')).toBeVisible();
  expect(onChoose).not.toHaveBeenCalled();
});

test('Home and Work overlay only their own endpoint and restore the last manual choice', async () => {
  await setup();
  const field = (name: 'origin' | 'destination') => screen.getByTestId('new-ride-' + name);
  const tap = (id: string) => fireEvent.press(screen.getByTestId(id));

  // Saving from a genuinely empty destination also enables the shortcut.
  await tap('destination-unset-home');
  await fireEvent.press(await screen.findByText('Weizmann Institute'));
  await tap('destination-home');
  expect(field('destination')).toHaveTextContent(/Choose destination$/);
  expect(button('Find routes')).toBeDisabled();

  await tap('origin-unset-work');
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  await tap('origin-home');
  await tap('origin-home');
  expect(field('origin')).toHaveTextContent(/Current location$/);

  // Even when the manually chosen address is saved, it isn't itself a shortcut.
  await fireEvent.press(field('destination'));
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  expect(screen.getByTestId('destination-work')).toHaveProp("accessibilityState", expect.objectContaining({ selected: false }));
  await tap('destination-home');
  await tap('destination-work');
  await tap('destination-work');
  expect(field('destination')).toHaveTextContent(/Rehovot Mall$/);

  await tap('destination-work');
  await fireEvent.press(field('destination'));
  await fireEvent.press(await screen.findByText('Weizmann Institute'));
  await tap('destination-work');
  await tap('destination-work');
  expect(field('destination')).toHaveTextContent(/Weizmann Institute$/);
  expect(field('origin')).toHaveTextContent(/Current location$/);
});

test('Home and Work can share an address without selecting four chips or routing to itself', async () => {
  await setup();
  const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
  const pickMall = async () => fireEvent.press(await screen.findByText('Rehovot Mall'));
  const selected = (field: string, slot: string, value: boolean) =>
    expect(screen.getByTestId(field + '-' + slot)).toHaveProp('accessibilityState', expect.objectContaining({ selected: value }));
  await tap('origin-unset-home'); await pickMall();
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Choose destination$/);
  await tap('destination-unset-work'); await pickMall();
  selected('origin', 'home', true); selected('origin', 'work', false);
  selected('destination', 'home', false); selected('destination', 'work', true);
  expect(button('Find routes')).toBeDisabled();
  expect(screen.getByText('Choose a different starting point or destination.')).toBeVisible();
  await tap('new-ride-origin'); await pickMall();
  selected('origin', 'work', false); selected('origin', 'home', false);
  expect(button('Find routes')).toBeDisabled();
  await tap('destination-work');
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Choose destination$/);
  selected('destination', 'work', false); selected('destination', 'home', false);
});

test.each([false, true])('actual Home/Work frames and following form sections respect reduced motion: %s', async reduced => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
  await setup(<MotionPreferences><PlanningScreen /></MotionPreferences>);
  const layout = reduced ? undefined : require('../helpers/motion-mock').LinearTransition;
  for (const id of ['origin-unset-home-surface-frame', 'origin-unset-work-surface-frame',
    'new-ride-destination-group', 'new-ride-actions-frame']) {
    expect(screen.getByTestId(id, {includeHiddenElements: true}).props.layout).toBe(layout);
  }
  await fireEvent.press(screen.getByTestId('new-ride-destination'));
  expect(screen.getByRole('header', {name: 'Destination'})).toBeVisible();
});

test('a failed durable save offers session-only use and a retry that confirms persistence', async () => {
  await setup();
  const place = (await mockApi.searchPlaces('Weizmann'))[0];
  jest.mocked(mockApi.setSavedPlace).mockResolvedValueOnce({place, persisted:false});
  await fireEvent.press(screen.getByTestId('new-ride-origin'));
  await press('Set Home');
  await fireEvent.changeText(screen.getByLabelText('Search for a place to save as Home'), 'Weizmann');
  await fireEvent.press(await screen.findByText('Weizmann Institute'));
  expect(await screen.findByText('Home is saved for this session only.')).toBeVisible();
  await press('Retry save');
  expect(screen.getByTestId('new-ride-origin')).toHaveTextContent(/Weizmann Institute$/);
  expect(mockApi.setSavedPlace).toHaveBeenCalledTimes(2);
});

test('New Ride uses the existing time control and sends the selected schedule with its actual endpoints', async () => {
  await setup();
  await fireEvent.press(screen.getByTestId('new-ride-destination'));
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  await press('Leave now');
  await fireEvent.press(screen.getByText('Arrive by'));
  await fireEvent.press(screen.getByText(/^[A-Z][a-z]{2}, Tomorrow$/));
  await press('Apply');
  expect(screen.getByRole('button',{name:/Arrive by .*Tomorrow/})).toBeVisible();
  expect(screen.queryByLabelText('Minutes')).toBeNull();
  await press('Find routes');
  expect(router.push).toHaveBeenLastCalledWith({pathname:'/plan/results',params:expect.objectContaining({
    destinationId:expect.any(String),timeMode:'arrive',timeAt:expect.stringMatching(/^\d{13}$/),
  })});
});

test('Where to? swaps origin and destination once a destination is selected', async () => {
  await setup();
  const swap = () => screen.getByLabelText('Swap starting point and destination');
  expect(swap()).toBeDisabled();
  await fireEvent.press(screen.getByTestId('new-ride-destination'));
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  expect(swap()).toBeEnabled();
  await fireEvent.press(swap());
  expect(screen.getByTestId('new-ride-origin')).toHaveTextContent(/Rehovot Mall$/);
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Current location$/);
  await fireEvent.press(swap());
  expect(screen.getByTestId('new-ride-origin')).toHaveTextContent(/Current location$/);
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Rehovot Mall$/);
});


test.each(['origin','destination'] as const)('comparison %s editor rejects the opposite stop and lets the rider pick again', async field => {
  const onChoose=jest.fn();
  await setup(<PlanningScreen picker={{field,otherEndpoint:{id:'azrieli'},onChoose,onBack:jest.fn()}}/>);
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a different starting point or destination.');
  expect(onChoose).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Weizmann Institute'));
  expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({id:'sarona'}));
});

test('current-location selection uses an actual fix and rejects an equivalent address with a different ID', async () => {
  const live=jest.spyOn(require('@/features/home/hooks/use-device-location'),'useDeviceLocation').mockReturnValue([35.02,32.05]);
  const onChoose=jest.fn();
  await setup(<PlanningScreen picker={{field:'origin',otherEndpoint:{id:'another-id',coordinates:[35.02,32.05]},onChoose,onBack:jest.fn()}}/>);
  await press('Current location');
  expect(onChoose).not.toHaveBeenCalled();
  live.mockReturnValue([35.02,32.06]);
  await fireEvent.changeText(screen.getByLabelText(/Search/),'X');
  await fireEvent.changeText(screen.getByLabelText(/Search/),'');
  await press('Current location');
  expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({id:'current-location',coordinates:[35.02,32.06]}));
});

test('map selection defers reverse lookup while backgrounded and does not repeat it on resume', async () => {
  const geocoder = jest.spyOn(mockApi, 'resolveMapPoint');
  jest.useFakeTimers();
  try {
    await setup(<PlanningScreen picker={{field:'destination', onChoose:jest.fn(), onBack:jest.fn()}} />);
    await press('Choose on map');
    await fireEvent(screen.getByTestId('map-camera'), 'pickerCenter', [35,32]);
    await act(() => focusManager.setFocused(false));
    await act(() => jest.advanceTimersByTime(1000));
    expect(geocoder).not.toHaveBeenCalled();
    await act(() => focusManager.setFocused(true));
    await act(async () => { jest.advanceTimersByTime(350); });
    expect(geocoder).toHaveBeenCalledTimes(1);
    await act(() => focusManager.setFocused(false));
    await act(() => focusManager.setFocused(true));
    await act(() => jest.advanceTimersByTime(1000));
    expect(geocoder).toHaveBeenCalledTimes(1);
  } finally {
    focusManager.setFocused(undefined);
    jest.useRealTimers();
  }
});

test.each(['unavailable', 'rejected'])('an %s saved-place write keeps the picker usable and allows retry', async failure => {
  await setup();
  await fireEvent.press(screen.getByTestId('destination-unset-home'));
  const result = await screen.findByText('Weizmann Institute');
  if (failure === 'rejected') jest.mocked(mockApi.setSavedPlace).mockRejectedValueOnce(new Error('offline'));
  else jest.mocked(mockApi.setSavedPlace).mockResolvedValueOnce(undefined);
  await fireEvent.press(result);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t save this place/);
  await fireEvent.press(screen.getByText('Weizmann Institute'));
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Weizmann Institute$/);
});

test('starting a new endpoint search clears the previous choice warning', async () => {
  await setup(<PlanningScreen picker={{field:'origin',otherEndpoint:{id:'azrieli'},onChoose:jest.fn(),onBack:jest.fn()}}/>);
  await fireEvent.press(await screen.findByText('Rehovot Mall'));
  expect(screen.getByRole('alert')).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText('Search for a starting point'), 'Weizmann');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(await screen.findByText('Weizmann Institute')).toBeVisible();
});

test('backing out while saving a place is not blocked and ignores the stale result', async () => {
  await setup();
  const place = (await mockApi.searchPlaces('Weizmann'))[0];
  let finish!: (value: { place: typeof place; persisted: boolean }) => void;
  jest.mocked(mockApi.setSavedPlace).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await fireEvent.press(screen.getByTestId('destination-unset-home'));
  await fireEvent.press(await screen.findByText('Weizmann Institute'));
  await press('Back');
  expect(screen.getByRole('header', { name: 'New ride' })).toBeVisible();
  await act(async () => { finish({ place, persisted: true }); });
  expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Choose destination$/);
  expect(screen.queryByTestId('destination-home')).toBeNull();
});

test('Find routes guards rapid double-taps without staying stuck disabled', async () => {
  const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1000);
  try {
    await setup();
    await fireEvent.press(screen.getByTestId('new-ride-destination'));
    await fireEvent.press(await screen.findByText('Rehovot Mall'));
    await press('Find routes');
    expect(button('Find routes')).toBeEnabled();
    nowSpy.mockReturnValue(1150);
    await press('Find routes');
    expect(router.push).toHaveBeenCalledTimes(1);
    nowSpy.mockReturnValue(1350);
    await press('Find routes');
    expect(router.push).toHaveBeenCalledTimes(2);
  } finally {
    nowSpy.mockRestore();
  }
});
