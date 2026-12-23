import React from 'react';
import {render} from '@testing-library/react-native';
import {TurboModuleRegistry} from 'react-native';
import {OpenFreeMap} from '@/features/home/components/open-free-map';
import type {MapStop} from '@/features/home/lib/open-free-map-config';

const mockLive = { markers:0, maps:0, sources:0, features:0 };
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('@/components/transit/station-sign', () => ({StationSign: () => null}));
jest.mock('@/features/home/lib/open-free-map-config', () => ({
  ...jest.requireActual('@/features/home/lib/open-free-map-config'),
  getThemedMapStyle: async () => ({version:8,sources:{},layers:[]}),
  getNativeThemedMapStyle: async () => JSON.stringify({version:8,sources:{},layers:[]}),
}));
jest.mock('@maplibre/maplibre-react-native', () => {
  const R = require('react');
  const passive = () => null;
  function Marker() { R.useLayoutEffect(() => { mockLive.markers++; return () => {mockLive.markers--}; },[]); return null; }
  function MapView({children,onDidFinishLoadingMap}:any) { R.useLayoutEffect(() => { mockLive.maps++; onDidFinishLoadingMap?.(); return () => {mockLive.maps--}; },[]); return children; }
  function Source({children,data}:any) { const n = data?.features?.length ?? 0; R.useLayoutEffect(() => { mockLive.sources++; mockLive.features+=n; return () => {mockLive.sources--; mockLive.features-=n}; },[n]); return children; }
  return {Map:MapView, Marker, GeoJSONSource: Source, Camera:passive, Layer:passive, Images:passive};
});

test('counts mounted map objects for a fixed 1,200-station feed', async () => {
  const original = TurboModuleRegistry.get;
  const moduleSpy = jest.spyOn(TurboModuleRegistry,'get').mockImplementation((name:any) =>
    (name==='MLRNMapViewModule' || name==='MLRNCameraModule' ? {} : original(name)) as any);
  const stops: MapStop[] = Array.from({length:1200},(_,i)=>({
    id:`station-${i}`,name:`Sample ${i}`,stationMode:(['bus','train','lightRail'] as const)[i%3],
    coordinates:[34.74+(i%40)*0.0005,32.06+Math.floor(i/40)*0.0005],
  }));
  let view;
  try {
    view=await render(<OpenFreeMap center={[34.75,32.07]} zoom={13} stops={stops} />);
    // On 7fd59fc this identical fixture mounted 1,200 projected RN views.
    expect(mockLive).toEqual({markers:0, maps:1, sources:1, features:1200});
  } finally { await view?.unmount(); moduleSpy.mockRestore(); }
});
