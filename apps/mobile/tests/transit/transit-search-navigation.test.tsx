import { BackHandler, Keyboard } from 'react-native';
import { SearchLocationContext } from '@/features/home/hooks/search-location';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, usePreventRemove } from 'expo-router';
import { createApiQueryClient } from '@/lib/query/query-provider';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { TransitSearchScreen } from '@/features/transit/screens/transit-search-screen';
import { backendClient } from '@/services/api/backend-client';

jest.mock('expo-router', () => ({
  router: {push:jest.fn(), canGoBack:()=>true, back:jest.fn()}, usePreventRemove:jest.fn(),
  useFocusEffect:(fn:()=>void)=>require('react').useEffect(fn,[fn]),
}));
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0})}));
jest.mock('@/animations/use-morph', () => ({useMorph:()=>({})}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('@shopify/flash-list', () => ({FlashList:require('react-native').FlatList}));

const line = {id:'route-510', shortName:'51', longName:'Petah Tikva – Tel Aviv', agencyId:'test', routeType:3, mode:'bus'} as const;
const stop = {id:'stop-3700', code:'3700', name:'תחנת דוגמה', lat:32.1, lon:34.8, mode:'rail'} as const;
const lineInput = 'Line number or destination';
const stationInput = 'Station name or stop number';
let client: ReturnType<typeof createApiQueryClient>;
beforeEach(() => { client = createApiQueryClient(); });
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});
function SearchTestProvider({children}: {children: ReactNode}) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

test('Search keeps its branded header and restores recents when cleared', async () => {
  await render(<TransitSearchScreen />, {wrapper:SearchTestProvider});
  expect(screen.getByRole('header', {name: 'Search'})).toBeVisible();
  expect(screen.getByLabelText('loba')).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  expect(screen.getByRole('header', {name: 'Results'})).toBeVisible();
  await fireEvent.press(screen.getByRole('button', {name: 'Clear search'}));
  expect(screen.getByLabelText(lineInput).props.value).toBe('');
  expect(screen.getByRole('header', {name: 'Recently searched'})).toBeVisible();
});

test('opens a backend line by route ID and leaves the query intact for Back', async () => {
  const fetchLines = jest.spyOn(backendClient, 'fetchLines').mockResolvedValue([line]);
  await render(<TransitSearchScreen />, {wrapper:SearchTestProvider});
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  await fireEvent.press(await screen.findByText(line.longName));
  expect(fetchLines).toHaveBeenCalledWith('51', 40, expect.anything(), undefined);
  expect(router.push).toHaveBeenCalledWith({pathname:'/lines/[id]',params:{id:line.id,source:'gtfs'}});
  expect(screen.getByLabelText(lineInput).props.value).toBe('51');
  expect(screen.getByRole('tab',{name:'Lines',selected:true})).toBeVisible();
  await fireEvent.press(screen.getByRole('button', {name: 'Clear search'}));
  expect(screen.getByText(line.longName)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', {name:/^Remove from recent searches/}));
  expect(screen.queryByText(line.longName)).toBeNull();
  expect(screen.queryByText('Clear all')).toBeNull();
});

test('failed transit search offers retry without clearing the query', async () => {
  const fetchLines = jest.spyOn(backendClient, 'fetchLines').mockRejectedValueOnce(new Error('offline')).mockResolvedValue([line]);
  await render(<TransitSearchScreen/>, {wrapper:SearchTestProvider});
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  await fireEvent.press(await screen.findByText('Couldn’t load results. Retry'));
  expect(await screen.findByText(line.longName)).toBeVisible();
  expect(screen.getByLabelText(lineInput).props.value).toBe('51');
  expect(fetchLines).toHaveBeenCalledTimes(2);
});

test('wrong-scope recovery transfers the Hebrew query and opens the backend station', async () => {
  jest.spyOn(backendClient, 'fetchLines').mockResolvedValue([]);
  const searchStops = jest.spyOn(backendClient, 'searchStops').mockResolvedValue([stop]);
  await render(<TransitSearchScreen/>, {wrapper:SearchTestProvider});
  await fireEvent.changeText(screen.getByLabelText(lineInput), stop.name);
  await fireEvent.press(await screen.findByRole('button',{name:'Search stations instead'}));
  expect(screen.getByLabelText(stationInput).props.value).toBe(stop.name);
  await fireEvent.press(await screen.findByRole('button', {name:/תחנת דוגמה.*Stop 3700/}));
  expect(searchStops).toHaveBeenCalledWith(stop.name, expect.anything(), undefined, undefined);
  expect(router.push).toHaveBeenCalledWith({pathname:'/station/[id]',params:{id:stop.id}});
  await screen.unmount();
  await render(<TransitSearchScreen/>, {wrapper:SearchTestProvider});
  expect(screen.getByLabelText(stationInput).props.value).toBe('');
  expect(screen.getByText(stop.name)).toBeVisible();
  await fireEvent.press(screen.getByText('Clear all'));
  expect(screen.getByText(stop.name)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', {name: 'Close'}));
  expect(screen.getByText(stop.name)).toBeVisible();
  await fireEvent.press(screen.getByText('Clear all'));
  await fireEvent.press(screen.getByTestId('confirmation-action'));
  expect(screen.queryByText(stop.name)).toBeNull();
  await fireEvent.press(screen.getByRole('tab', {name:'Lines'}));
  await screen.unmount();
  await render(<TransitSearchScreen/>, {wrapper:SearchTestProvider});
  expect(screen.getByLabelText(lineInput)).toBeVisible();
});

test('equivalent station searches reuse the cached request and preserve the typed text', async () => {
  const searchStops = jest.spyOn(backendClient, 'searchStops').mockResolvedValue([stop]);
  await render(<TransitSearchScreen/>, {wrapper:SearchTestProvider});
  await fireEvent.press(screen.getByRole('tab', {name:'Stations'}));
  const input = () => screen.getByLabelText(stationInput);
  for (const value of ['Central Station', 'CENTRAL  STATION', 'central station']) {
    await fireEvent.changeText(input(), value);
    expect(await screen.findByText(stop.name)).toBeVisible();
    expect(input().props.value).toBe(value);
  }
  await fireEvent.changeText(input(), '3700');
  await screen.findByText(stop.name);
  await fireEvent.changeText(input(), 'central station');
  await screen.findByText(stop.name);
  expect(searchStops.mock.calls.map(([query]) => query)).toEqual(['central station', '3700']);
});


test('rail mode filters browse both train and light rail stations before typing', async () => {
  const searchStops = jest.spyOn(backendClient, 'searchStops').mockResolvedValue([stop]);
  await render(<TransitSearchScreen/>, {wrapper:SearchTestProvider});
  await fireEvent.press(screen.getByRole('tab', {name:'Stations'}));
  await fireEvent.press(screen.getByText('Train'));
  await screen.findByText(stop.name);
  await fireEvent.press(screen.getByText('Light rail'));
  await screen.findByText(stop.name);
  expect(searchStops.mock.calls.map(([query, , mode]) => [query, mode]))
    .toEqual([['', 'rail'], ['', 'light_rail']]);
});

test('uses the current area and drops distance when the fix expires', async () => {
  const near = {key: 1, lat: 32, lon: 35};
  const fetchLines = jest.spyOn(backendClient, 'fetchLines')
    .mockResolvedValueOnce([{...line, agencyName: 'Example', distanceMeters: 350}])
    .mockResolvedValue([line]);
  const view = (value?: typeof near) => <SearchLocationContext.Provider value={value}>
    <TransitSearchScreen />
  </SearchLocationContext.Provider>;
  const {rerender} = await render(view(near), {wrapper:SearchTestProvider});
  await fireEvent.press(screen.getByRole('tab', {name:'Lines'}));
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  expect(await screen.findByText(/Example · 350 m/)).toBeVisible();
  expect(fetchLines).toHaveBeenCalledWith('51', 40, expect.anything(), near);
  await rerender(view());
  expect(await screen.findByText(line.longName)).toBeVisible();
  expect(fetchLines).toHaveBeenLastCalledWith('51', 40, expect.anything(), undefined);
  expect(screen.queryByText(/350 m/)).toBeNull();
});

test('destination and proximity labels switch to the public origin in recent searches', async () => {
  jest.spyOn(backendClient, 'fetchLines').mockResolvedValue([{
    ...line, longName:'Origin-City<->Terminal-Town-10', destinationName:'Central', destinationCity:'Town',
    originName:'First stop', originCity:'City', nearestStopName:'Market', distanceMeters:350,
  }]);
  await render(<TransitSearchScreen />, {wrapper:SearchTestProvider});
  await fireEvent.press(screen.getByRole('tab', {name:'Lines'}));
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  await screen.findByText('Nearest stop: Market');
  expect(screen.queryByText(/<->/)).toBeNull();
  await fireEvent.press(screen.getByText('Toward Central, Town'));
  await fireEvent.press(screen.getByRole('button', {name:'Clear search'}));
  expect(screen.getByText('From: First stop, City')).toBeVisible();
  expect(screen.queryByText(/Market|350 m/)).toBeNull();
});

test('Back dismisses the focused keyboard, then clears text, then allows navigation', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({remove: jest.fn()});
  const back = () => listen.mock.calls[listen.mock.calls.length - 1][1]();
  await render(<TransitSearchScreen />, {wrapper:SearchTestProvider});
  await fireEvent.press(screen.getByRole('tab', {name:'Lines'}));
  await fireEvent(screen.getByLabelText(lineInput), 'focus');
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  await act(async () => { expect(back()).toBe(true); });
  expect(dismiss).toHaveBeenCalled();
  expect(screen.getByLabelText(lineInput).props.value).toBe('51');
  await act(async () => { expect(back()).toBe(true); });
  expect(screen.getByLabelText(lineInput).props.value).toBe('');
  expect(back()).toBe(false);
});

test('iOS header and swipe Back preserve the query while focused and clear it before leaving', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const guard = jest.mocked(usePreventRemove);
  await render(<TransitSearchScreen />, {wrapper:SearchTestProvider});
  const input = screen.getByLabelText(lineInput);
  await fireEvent(input, 'focus');
  await fireEvent.changeText(input, '51');
  const back = screen.getByRole('button', {name:'Back'});
  await fireEvent.press(back);
  expect(dismiss).toHaveBeenCalled();
  expect(input.props.value).toBe('51');
  expect(router.back).not.toHaveBeenCalled();
  const [enabled, intercept] = guard.mock.calls[guard.mock.calls.length - 1];
  expect(enabled).toBe(true);
  const repeat = jest.fn();
  await act(async () => { intercept?.({data:{action:{type:'POP'}}, repeat}); });
  expect(input.props.value).toBe('');
  expect(repeat).not.toHaveBeenCalled();
  expect(guard.mock.calls[guard.mock.calls.length - 1][0]).toBe(false);
  await fireEvent.press(back);
  expect(router.back).toHaveBeenCalled();
});
