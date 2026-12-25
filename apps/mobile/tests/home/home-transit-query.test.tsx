import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { type ReactNode } from 'react';
import { backendClient, type StopBounds } from '@/services/api/backend-client';
import { useHomeTransit } from '@/features/home/hooks/use-home-transit';

const firstViewport: StopBounds = [34.61, 31.81, 34.71, 31.91];
const nextViewport: StopBounds = [35.21, 31.41, 35.31, 31.51];

function wrapper(client: QueryClient) {
  return ({children}: {children: ReactNode}) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

afterEach(() => jest.restoreAllMocks());

test('Home keeps loaded stops and their previews across pans and zoom changes', async () => {
  const firstStop = {id: 'west', name: 'West stop', code: '123', lat: 31.9, lon: 34.7};
  const nextStop = {id: 'east', name: 'East stop', lat: 31.5, lon: 35.3};
  const fetchStops = jest.spyOn(backendClient, 'fetchStops')
    .mockResolvedValueOnce([firstStop]).mockResolvedValueOnce([nextStop]).mockResolvedValue([]);
  const fetchDepartures = jest.spyOn(backendClient, 'fetchDepartures').mockResolvedValue({
    source: 'scheduled', status: 'available', departures: [{
      tripId: 'trip', stopId: firstStop.id, stopSequence: 2, routeId: 'route', line: '7',
      destination: 'Terminal', mode: 'bus', departureAt: new Date(Date.now() + 300_000).toISOString(), pickupType: 0,
    }],
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false, gcTime: Infinity}}});
  const initialProps: {bounds?: StopBounds; id?: string; zoom?: number; scope?: string} = {};
  const hook = await renderHook(({bounds, id, zoom = 15, scope}: typeof initialProps) => useHomeTransit(bounds && {bounds, zoom, scope}, id),
    {initialProps, wrapper: wrapper(client)});
  try {
    expect(fetchStops).not.toHaveBeenCalled();
    await hook.rerender({bounds: firstViewport, id: firstStop.id});
    await waitFor(() => expect(hook.result.current.preview).toMatchObject({
      id: firstStop.id, number: '123', source: 'scheduled',
      departures: [{line:'7', destination:'Terminal', minutes:5}],
    }));
    expect(fetchStops).toHaveBeenNthCalledWith(1, [34.6, 31.8, 34.72, 31.92], 48, true, expect.anything(), {includeMode:true, railFilter:undefined});

    expect(fetchDepartures).toHaveBeenCalledWith(firstStop.id, undefined, expect.anything());
    await hook.rerender({bounds: nextViewport, id: firstStop.id});
    await waitFor(() => expect(hook.result.current.nearby?.stations.map(stop => stop.id)).toEqual([firstStop.id, nextStop.id]));
    expect(fetchStops).toHaveBeenNthCalledWith(2, [35.2, 31.4, 35.32, 31.52], 48, true, expect.anything(), {includeMode:true, railFilter:undefined});
    expect(hook.result.current.preview?.id).toBe(firstStop.id);

    await hook.rerender({bounds: nextViewport, zoom: 10.75});
    expect(hook.result.current.nearby?.stations.map(stop => stop.id)).toEqual([firstStop.id, nextStop.id]);

    await hook.rerender({bounds: [34, 31, 36, 33], zoom: 8});
    expect(hook.result.current.nearby?.stations.map(stop => stop.id)).toEqual([firstStop.id, nextStop.id]);
    await hook.rerender({bounds: nextViewport, zoom: 10.75});
    expect(hook.result.current.nearby?.stations.map(stop => stop.id)).toEqual([firstStop.id, nextStop.id]);

    await hook.rerender({});
    expect(hook.result.current.nearby).toBeUndefined();
    await hook.rerender({bounds: firstViewport});
    expect(hook.result.current.nearby?.stations[0].id).toBe(firstStop.id);
    expect(fetchStops).toHaveBeenCalledTimes(2);

    await hook.rerender({bounds: nextViewport, zoom: 10.75, scope: 'approximate'});
    expect(hook.result.current.nearby).toBeUndefined();
  } finally {
    await hook.unmount();
    client.clear();
  }
});

test('Home exposes a failed stop request and can retry the same viewport', async () => {
  const fetchStops = jest.spyOn(backendClient, 'fetchStops')
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
  const client = new QueryClient({defaultOptions: {queries: {retry: false, gcTime: Infinity}}});
  const hook = await renderHook(() => useHomeTransit({bounds: firstViewport, zoom: 15}), {wrapper: wrapper(client)});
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

test('leaving Home keeps the current neighborhood and drops earlier stops from the map', async () => {
  const fetchStops = jest.spyOn(backendClient, 'fetchStops')
    .mockResolvedValueOnce([{id:'west', name:'West', lat:31.9, lon:34.7}])
    .mockResolvedValueOnce([{id:'east', name:'East', lat:31.5, lon:35.3}]).mockResolvedValue([]);
  const overview: StopBounds = [34, 31, 36, 33];
  const client = new QueryClient();
  const hook = await renderHook(({bounds, zoom, focused}) =>
    useHomeTransit({bounds, zoom}, undefined, focused, focused),
    {initialProps: {bounds:firstViewport, zoom:15, focused:true}, wrapper:wrapper(client)});
  try {
    const stops = () => hook.result.current.nearby?.stations.map(stop => stop.id);
    await waitFor(() => expect(stops()).toEqual(['west']));
    await hook.rerender({bounds:nextViewport, zoom:15, focused:true});
    await waitFor(() => expect(stops()).toEqual(['west','east']));
    await hook.rerender({bounds:overview, zoom:8, focused:true});
    expect(stops()).toEqual(['west','east']);
    await hook.rerender({bounds:overview, zoom:8, focused:false});
    expect(stops()).toEqual(['east']);
    await hook.rerender({bounds:nextViewport, zoom:10.75, focused:true});
    expect(stops()).toEqual(['east']);
    expect(fetchStops).toHaveBeenCalledTimes(2);
  } finally {
    await hook.unmount();
    client.clear();
  }
});

test('rapid camera settles only load the final viewport', async () => {
  const fetchStops = jest.spyOn(backendClient, 'fetchStops').mockResolvedValue([]);
  const client = new QueryClient();
  const hook = await renderHook(({bounds}: {bounds: StopBounds}) => useHomeTransit({bounds, zoom: 15}),
    {initialProps: {bounds: firstViewport}, wrapper: wrapper(client)});
  try {
    expect(fetchStops).not.toHaveBeenCalled();
    await hook.rerender({bounds: nextViewport});
    await waitFor(() => expect(fetchStops).toHaveBeenCalledTimes(1));
    expect(fetchStops).toHaveBeenCalledWith([35.2, 31.4, 35.32, 31.52], 48, true, expect.anything(), {includeMode:true, railFilter:undefined});
  } finally {
    await hook.unmount();
    client.clear();
  }
});

test('Home preloads rail and waits for the bus fade range before loading buses', async () => {
  const train = {id:'train', name:'Train', lat:31.9, lon:34.7, mode:'rail'} as const;
  const tram = {id:'tram', name:'Light rail', lat:31.901, lon:34.701, mode:'light_rail'} as const;
  const bus = {id:'bus', name:'Bus', lat:31.902, lon:34.702, mode:'bus'} as const;
  const detail = jest.spyOn(backendClient, 'fetchStops')
    .mockResolvedValueOnce([train]).mockResolvedValueOnce([train, tram]).mockResolvedValueOnce([train, tram, bus]);
  const client = new QueryClient();
  const hook = await renderHook(({zoom}) => useHomeTransit({bounds:firstViewport, zoom}),
    {initialProps: {zoom: 4}, wrapper: wrapper(client)});
  try {
    await waitFor(() => expect(hook.result.current.nearby?.stations.map(stop => stop.stationMode))
      .toEqual(['train']));
    expect(detail).toHaveBeenNthCalledWith(1, [34.6, 31.8, 34.72, 31.92], 96, true, expect.anything(), {includeMode:true, railFilter:'train'});

    await hook.rerender({zoom: 9.5});
    await waitFor(() => expect(hook.result.current.nearby?.stations.map(stop => stop.stationMode)).toEqual(['train', 'lightRail']));
    expect(detail).toHaveBeenNthCalledWith(2, [34.6, 31.8, 34.72, 31.92], 96, true, expect.anything(), {includeMode:true, railFilter:'rail'});
    await hook.rerender({zoom: 13.25});
    await waitFor(() => expect(hook.result.current.nearby?.stations.map(stop => stop.stationMode))
      .toEqual(['train','lightRail','bus']));
    expect(detail).toHaveBeenNthCalledWith(3, [34.6, 31.8, 34.72, 31.92], 48, true, expect.anything(), {includeMode:true, railFilter:undefined});
  } finally {
    await hook.unmount();
    client.clear();
  }
});
