import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { createApiQueryClient } from '@/lib/query/query-provider';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { TransitSearchScreen } from '@/features/transit/screens/transit-search-screen';
import { backendClient } from '@/services/api/backend-client';

jest.mock('expo-router', () => ({
  router: {push:jest.fn()},
  useFocusEffect:(fn:()=>void)=>require('react').useEffect(fn,[fn]),
}));
jest.mock('@/components/ui/screen', () => ({Screen:require('react-native').View}));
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

test('opens a backend line by route ID and leaves the query intact for Back', async () => {
  const fetchLines = jest.spyOn(backendClient, 'fetchLines').mockResolvedValue([line]);
  await render(<TransitSearchScreen />, {wrapper:SearchTestProvider});
  await fireEvent.changeText(screen.getByLabelText(lineInput), '51');
  await fireEvent.press(await screen.findByText(line.longName));
  expect(fetchLines).toHaveBeenCalledWith('51', 40, expect.anything());
  expect(router.push).toHaveBeenCalledWith({pathname:'/lines/[id]',params:{id:line.id,source:'gtfs'}});
  expect(screen.getByLabelText(lineInput).props.value).toBe('51');
  expect(screen.getByRole('tab',{name:'Lines',selected:true})).toBeVisible();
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
  expect(searchStops).toHaveBeenCalledWith(stop.name, expect.anything(), undefined);
  expect(router.push).toHaveBeenCalledWith({pathname:'/station/[id]',params:{id:stop.id}});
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
