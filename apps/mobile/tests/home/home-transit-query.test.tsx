import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { type ReactNode } from 'react';
import { backendClient, type StopBounds } from '@/services/api/backend-client';
import { homeTransit } from '@/features/home/api/home-transit';
import { useHomeTransit } from '@/features/home/hooks/use-home-transit';

const firstViewport: StopBounds = [34.61, 31.81, 34.71, 31.91];
const nextViewport: StopBounds = [35.21, 31.41, 35.31, 31.51];

function wrapper(client: QueryClient) {
  return ({children}: {children: ReactNode}) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

afterEach(() => jest.restoreAllMocks());

test('Home requests stops for each settled viewport and scopes the selected preview to its results', async () => {
  const firstStop = {id: 'west', name: 'West stop', code: '123', lat: 31.9, lon: 34.7};
  const nextStop = {id: 'east', name: 'East stop', lat: 31.5, lon: 35.3};
  const fetchStops = jest.spyOn(backendClient, 'fetchStopMap')
    .mockResolvedValueOnce({stops:[firstStop],clusters:[]}).mockResolvedValueOnce({stops:[nextStop],clusters:[]});
  const fetchDepartures = jest.spyOn(backendClient, 'fetchDepartures').mockResolvedValue({
    source: 'scheduled', status: 'available', departures: [{
      tripId: 'trip', stopId: firstStop.id, stopSequence: 2, routeId: 'route', line: '7',
      destination: 'Terminal', mode: 'bus', departureAt: new Date(Date.now() + 300_000).toISOString(), pickupType: 0,
    }],
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false, gcTime: Infinity}}});
  const initialProps: {bounds?: StopBounds; id?: string} = {};
  const hook = await renderHook(({bounds, id}: typeof initialProps) => useHomeTransit(bounds, id),
    {initialProps, wrapper: wrapper(client)});
  try {
    expect(fetchStops).not.toHaveBeenCalled();
    await hook.rerender({bounds: firstViewport, id: firstStop.id});
    await waitFor(() => expect(hook.result.current.preview).toMatchObject({
      id: firstStop.id, number: '123', source: 'scheduled',
      departures: [{line:'7', destination:'Terminal', minutes:5}],
    }));
    expect(fetchStops).toHaveBeenNthCalledWith(1, [34.6, 31.8, 34.72, 31.92], expect.anything());

    expect(fetchDepartures).toHaveBeenCalledWith(firstStop.id, undefined, expect.anything());
    await hook.rerender({bounds: nextViewport, id: firstStop.id});
    await waitFor(() => expect(hook.result.current.nearby?.stations.map(stop => stop.id)).toEqual([nextStop.id]));
    expect(fetchStops).toHaveBeenNthCalledWith(2, [35.2, 31.4, 35.32, 31.52], expect.anything());
    expect(hook.result.current.preview).toBeUndefined();

    await hook.rerender({});
    expect(hook.result.current.nearby).toBeUndefined();
    await hook.rerender({bounds: firstViewport});
    await waitFor(() => expect(hook.result.current.nearby?.stations[0].id).toBe(firstStop.id));
    expect(fetchStops).toHaveBeenCalledTimes(2);
  } finally {
    await hook.unmount();
    client.clear();
  }
});

test('Home exposes a failed stop request and can retry the same viewport', async () => {
  const fetchStops = jest.spyOn(backendClient, 'fetchStopMap')
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({stops:[],clusters:[]});
  const client = new QueryClient({defaultOptions: {queries: {retry: false, gcTime: Infinity}}});
  const hook = await renderHook(() => useHomeTransit(firstViewport), {wrapper: wrapper(client)});
  try {
    await waitFor(() => expect(hook.result.current.failed).toBe(true));
    await hook.result.current.retry();
    await waitFor(() => expect(hook.result.current.nearby?.stations).toEqual([]));
    expect(hook.result.current.failed).toBe(false);
    expect(fetchStops).toHaveBeenCalledTimes(2);
  } finally {
    await hook.unmount();
    client.clear();
  }
});

test('rapid camera settles only load the final viewport', async () => {
  const fetchStops = jest.spyOn(backendClient, 'fetchStopMap').mockResolvedValue({stops:[],clusters:[]});
  const client = new QueryClient();
  const hook = await renderHook(({bounds}: {bounds: StopBounds}) => useHomeTransit(bounds),
    {initialProps: {bounds: firstViewport}, wrapper: wrapper(client)});
  try {
    expect(fetchStops).not.toHaveBeenCalled();
    await hook.rerender({bounds: nextViewport});
    await waitFor(() => expect(fetchStops).toHaveBeenCalledTimes(1));
    expect(fetchStops).toHaveBeenCalledWith([35.2, 31.4, 35.32, 31.52], expect.anything());
  } finally {
    await hook.unmount();
    client.clear();
  }
});

test('a wide viewport preserves the exact server cluster count and position', async () => {
  const fetchStopMap = jest.spyOn(backendClient, 'fetchStopMap').mockResolvedValue({
    stops: [], clusters: [{id: '32:35', count: 3739, lat: 32, lon: 35}],
  });
  const {signal} = new AbortController();
  const result = await homeTransit.nearby([34, 31, 36, 33], signal);
  expect(fetchStopMap).toHaveBeenCalledWith([34, 31, 36, 33], signal);
  expect(result.stations).toEqual([]);
  expect(result.clusters).toEqual([{id:'stop-cluster:32:35', name:'3739', coordinates:[35,32], clusterCount:3739}]);
});
