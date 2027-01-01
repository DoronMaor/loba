import {act,fireEvent,render,screen} from '@testing-library/react-native';
import {TurboModuleRegistry} from 'react-native';
import {OpenFreeMap} from '@/features/home/components/open-free-map';
import {AppColorSchemeContext, themes, type AppColorScheme} from '@/theme';
import type {MapStop} from '@/features/home/lib/open-free-map-config';
import type {MapPoint} from '@/features/home/lib/location-motion';
import type {ComponentProps} from 'react';
import type {Map as MapView} from '@maplibre/maplibre-react-native';

let mockMap:ComponentProps<typeof MapView>;
type Source = {id:string;data:unknown;animatedProps?:{data:string};onPress?:(event:unknown)=>void};
const mockSources = new Map<string, Source>();
const mockInitialBounds = [34.7, 32, 34.9, 32.2];
const mockInitialCenter = [34.8, 32.1];
const mockGetViewState = jest.fn(async () => ({bounds:mockInitialBounds, zoom:13, center:mockInitialCenter, bearing:0}));
const mockProjected=jest.fn(()=>null), mockPositions=jest.fn(), mockMapRenders=jest.fn(), mockBitmap=jest.fn(()=>null), mockCamera=jest.fn();
jest.mock('react-native-reanimated',()=>({
  ...require('../helpers/motion-mock'),__esModule:true,default:{View:require('react-native').View,createAnimatedComponent:(c:unknown)=>c},cancelAnimation:jest.fn(),
  useSharedValue:(value:number)=>require('react').useRef({value}).current,
  useAnimatedProps:(f:()=>{data:string})=>{const props=f();mockPositions(props.data);return props;},
  Easing:{linear:(n:number)=>n},
}));
jest.mock('@/features/home/hooks/use-device-heading',()=>({useDeviceHeading:()=>45}));
jest.mock('@/animations/motion-preferences',()=>({useReducedMotion:()=>false}));
jest.mock('@/animations/use-morph',()=>({useMorph:()=>({})}));
jest.mock('@/features/home/lib/open-free-map-config',()=>({
  ...jest.requireActual('@/features/home/lib/open-free-map-config'),
  getNativeThemedMapStyle: async (scheme: AppColorScheme) => `test-${scheme}-style`,
}));
jest.mock('@maplibre/maplibre-react-native',()=>{
  const React=require('react');
  return {
    Map:React.forwardRef((p:ComponentProps<typeof MapView>, ref: unknown) => {
      React.useImperativeHandle(ref, () => ({getViewState: mockGetViewState}));
      mockMapRenders();
      mockMap = p;
      return p.children;
    }),
    Marker:()=>mockProjected(),ViewAnnotation:()=>mockBitmap(),
    GeoJSONSource:(p:Source&{children:React.ReactNode})=>{mockSources.set(p.id,p);const prev=React.useRef(undefined);if (p.id==='loba-current-location' && p.data!==prev.current){mockPositions(p.data);prev.current=p.data;} React.useEffect(()=>()=>{mockSources.delete(p.id);},[p.id]);return p.children;},
    Images:()=>null,Layer:()=>null,Camera:({ref}:{ref:unknown})=>{
      React.useImperativeHandle(ref,()=>({
        jumpTo:mockCamera,easeTo:mockCamera,setStop:async (options:unknown) => { mockCamera(options); },
      }));return null;
    },
  };
});

test('Home replaces the native compass and resets bearing without moving the camera', async () => {
  const orig = TurboModuleRegistry.get;
  const spy = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : orig(name));
  const rotation = jest.fn();
  const ui = (key: number) => <OpenFreeMap center={[34.8,32.1]} zoom={13} cameraMode="explore"
    onMapRotated={rotation} northResetKey={key}/>;
  const view = await render(ui(0));
  try {
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    expect(mockMap.compass).toBe(false);
    expect(rotation).toHaveBeenLastCalledWith(false);
    await act(() => mockMap.onRegionIsChanging?.({nativeEvent:{bearing:5}} as never));
    expect(rotation).toHaveBeenLastCalledWith(true);
    await act(() => mockMap.onRegionIsChanging?.({nativeEvent:{bearing:90}} as never));
    expect(rotation).toHaveBeenCalledTimes(2);
    await view.rerender(ui(1));
    expect(mockCamera).toHaveBeenLastCalledWith({bearing:0, duration:200, easing:'ease'});
  } finally {
    await view.unmount();
    mockCamera.mockClear();
    spy.mockRestore();
  }
});

test('an interactive map without its own controls uses the shared compass', async () => {
  const originalGet = TurboModuleRegistry.get;
  const registry = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : originalGet(name));
  try {
    await render(<OpenFreeMap center={[34.8, 32.1]} zoom={13} cameraMode="explore" />);
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    expect(screen.queryByRole('button', {name: 'Point map north'})).toBeNull();
    await act(() => mockMap.onRegionIsChanging?.({nativeEvent: {bearing: 35}} as never));
    await fireEvent.press(screen.getByRole('button', {name: 'Point map north'}));
    expect(mockCamera).toHaveBeenLastCalledWith({bearing: 0, duration: 200, easing: 'ease'});
  } finally {
    mockCamera.mockClear();
    registry.mockRestore();
  }
});

test('Home recovers an invalid startup viewport without a camera gesture', async () => {
  const originalGet = TurboModuleRegistry.get;
  const registry = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : originalGet(name));
  const viewport = jest.fn();
  mockGetViewState.mockResolvedValueOnce({bounds: [0, 0, 0, 0], zoom: 13, center: mockInitialCenter, bearing: 0});
  try {
    await render(<OpenFreeMap center={[34.8, 32.1]} zoom={13} cameraMode="explore" onViewportChange={viewport} />);
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    expect(viewport).not.toHaveBeenCalled();
    await act(() => mockMap.onDidFinishRenderingFrame?.({} as never));
    expect(viewport).toHaveBeenCalledWith(mockInitialBounds, 13, mockInitialCenter);
    expect(mockMap.onDidFinishRenderingFrame).toBeUndefined();
  } finally {
    mockCamera.mockClear();
    registry.mockRestore();
  }
});

test('Home samples a pinch before release and always publishes the final viewport', async () => {
  const originalGet = TurboModuleRegistry.get;
  const registry = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : originalGet(name));
  jest.useFakeTimers();
  const viewport = jest.fn();
  const event = (zoom: number) => ({
    nativeEvent: {bounds: mockInitialBounds, zoom, center: mockInitialCenter, bearing: 0, userInteraction: true},
  } as never);
  try {
    await render(<OpenFreeMap zoom={12} cameraMode="explore" onViewportChange={viewport} />);
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    viewport.mockClear();
    await act(() => mockMap.onRegionIsChanging?.(event(13)));
    expect(viewport).toHaveBeenLastCalledWith(mockInitialBounds, 13, mockInitialCenter);
    await act(() => mockMap.onRegionIsChanging?.(event(13.2)));
    expect(viewport).toHaveBeenCalledTimes(1);
    await act(() => mockMap.onRegionIsChanging?.(event(13.4)));
    await act(() => jest.advanceTimersByTime(400));
    expect(viewport).toHaveBeenLastCalledWith(mockInitialBounds, 13.4, mockInitialCenter);
    await act(() => mockMap.onRegionIsChanging?.(event(13.5)));
    await act(() => mockMap.onRegionDidChange?.(event(13.6)));
    await act(() => jest.advanceTimersByTime(400));
    expect(viewport).toHaveBeenLastCalledWith(mockInitialBounds, 13.6, mockInitialCenter);
  } finally {
    jest.useRealTimers();
    registry.mockRestore();
  }
});

test('Home switches the basemap style on the mounted camera', async () => {
  const originalGet = TurboModuleRegistry.get;
  const registry = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : originalGet(name));
  const center: MapPoint = [34.8, 32.1];
  const saved: MapStop[] = (['home', 'work'] as const).map(icon => ({
    id: icon, name: icon, coordinates: center, guidance: {icon, label: icon, color: themes.light.colors.dark},
  }));
  const stops: MapStop[] = [
    ...saved,
    {id: 'start', name: 'Start', coordinates: center,
      guidance: {icon: 'walk', label: 'Start', color: themes.light.colors.ink}},
    {id: 'destination', name: 'Destination', coordinates: center,
      guidance: {icon: 'flag', label: 'Destination', color: themes.light.colors.dark}},
  ];
  const ui = (scheme: AppColorScheme) => <AppColorSchemeContext.Provider value={scheme}>
    <OpenFreeMap center={center} zoom={13} cameraMode="explore" stops={stops} />
  </AppColorSchemeContext.Provider>;
  try {
    const view = await render(ui('light'));
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    expect(mockMap.mapStyle).toBe('test-light-style');
    expect(mockSources.get('loba-guidance')?.data).toMatchObject({features: [
      {properties: {icon: 'loba-walk', color: themes.light.colors.ink}},
      {properties: {icon: 'loba-home', color: themes.light.colors.selectionSurface}},
      {properties: {icon: 'loba-work', color: themes.light.colors.selectionSurface}},
      {properties: {icon: 'loba-flag', color: themes.light.colors.dark}},
    ]});
    mockCamera.mockClear();
    await view.rerender(ui('dark'));
    expect(mockMap.mapStyle).toBe('test-dark-style');
    expect(mockSources.get('loba-guidance')?.data).toMatchObject({features: [
      {properties: {icon: 'loba-walk-dark', color: themes.dark.colors.selectionSurface}},
      {properties: {icon: 'loba-home-dark', color: themes.dark.colors.selectionSurface}},
      {properties: {icon: 'loba-work-dark', color: themes.dark.colors.selectionSurface}},
      {properties: {icon: 'loba-flag-dark', color: themes.dark.colors.selectionSurface}},
    ]});
    expect(mockMap.pointerEvents).toBeUndefined();
    expect(mockCamera).not.toHaveBeenCalled();
    await view.unmount();
  } finally {
    mockCamera.mockClear();
    registry.mockRestore();
  }
});

test('Home keeps cluster badges at their centers even when the location dot overlaps', async () => {
  const orig = TurboModuleRegistry.get;
  const spy = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : orig(name));
  const fix: MapPoint = [34.8,32.1];
  const stops: MapStop[] = [
    {id:'cluster', name:'5', coordinates:fix, clusterCount:5, stationMode:'train'},
    {id:'tram-cluster', name:'3', coordinates:fix, clusterCount:3, stationMode:'lightRail'},
  ];
  const view = await render(<OpenFreeMap center={fix} zoom={10} cameraMode="explore"
    userLocation={fix} stops={stops} onViewportChange={jest.fn()}/>);
  try {
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    const clusters = () => (mockSources.get('loba-stations')?.data as GeoJSON.FeatureCollection).features;
    expect(clusters().map(cluster => cluster.geometry)).toEqual([
      {type:'Point', coordinates:fix}, {type:'Point', coordinates:fix},
    ]);
    expect(JSON.parse(mockSources.get('loba-current-location')?.data as string)).toEqual({type:'Point', coordinates:fix});
  } finally {
    await view.unmount();
    spy.mockRestore();
  }
});

test('location, selected station, route dots and vehicle use map-native projection throughout manual pan and zoom',async()=>{
  const orig=TurboModuleRegistry.get;
  const spy=jest.spyOn(TurboModuleRegistry,'get').mockImplementation(name=>
    name==='MLRNMapViewModule'||name==='MLRNCameraModule'?{} as never:orig(name));
  const fix:MapPoint=[34.8,32.1];
  const stops:MapStop[]=[
    {id:'a',name:'A',stationMode:'train',coordinates:[34.81,32.1]},
    {id:'b',name:'B',stationMode:'lightRail',coordinates:[34.82,32.1]},
    {id:'d',name:'Intermediate',guidance:{icon:'dot',label:'Stop',color:'currentColor'},coordinates:[34.83,32.1]},
    {id:'vehicle',name:'Bus',busLine:'51',coordinates:[34.84,32.1]},
  ];
  const select=jest.fn(), explore=jest.fn(), viewport=jest.fn();
  const ui=(userLocation:MapPoint|undefined)=> <OpenFreeMap userLocation={userLocation} showHeading stops={stops}
    selectedStopId="a" onSelectStop={select} onExplore={explore} onViewportChange={viewport} center={fix} zoom={13} cameraMode="explore"/>;
  let v;
  try {
    v=await render(ui(fix));
    await act(()=>mockMap.onDidFinishLoadingMap?.({} as never));
    expect(viewport).toHaveBeenCalledWith(mockInitialBounds, 13, mockInitialCenter);
    const selected=mockSources.get('loba-selected-station')!;
    const selectedFeature=(selected.data as GeoJSON.FeatureCollection).features[0];
    expect(selectedFeature).toMatchObject({geometry:{coordinates:stops[0].coordinates},properties:{stationId:'a',iconScale:1.18}});
    const pos=mockSources.get('loba-current-location')!;
    expect(pos.animatedProps).toBeUndefined();
    expect(JSON.parse(pos.data as string)).toEqual({type:'Point',coordinates:fix});
    expect(mockSources.get('loba-guidance')?.data).toMatchObject({features:expect.arrayContaining([expect.objectContaining({geometry:{type:'Point',coordinates:stops[2].coordinates}})])});
    expect(mockBitmap).not.toHaveBeenCalled();
    const before=mockPositions.mock.calls.length;
    for(let i=0;i<4;i++){
      const bounds = [34.9 + i/100, 32.3, 35.1 + i/100, 32.5];
      const center = [35+i/100,32.4];
      const e={nativeEvent:{center,bounds,zoom:13+i,userInteraction:true}} as never;
      await act(()=>mockMap.onRegionWillChange?.(e));
      await act(()=>mockMap.onRegionDidChange?.(e));
      expect(viewport).toHaveBeenLastCalledWith(bounds, 13+i, center);
    }
    expect(mockPositions).toHaveBeenCalledTimes(before);
    expect(mockSources.get('loba-selected-station')?.data).toBe(selected.data);
    expect(mockProjected).not.toHaveBeenCalled();
    expect(mockCamera).not.toHaveBeenCalled();
    const stopPropagation=jest.fn();
    await act(()=>selected.onPress?.({nativeEvent:{features:[selectedFeature]},stopPropagation}));
    expect(stopPropagation).toHaveBeenCalledTimes(1);expect(select).toHaveBeenCalledWith('a');
    expect(explore).toHaveBeenCalledTimes(4);
    // Actual fixes arrive independently of map gestures.
    await v.rerender(ui([34.801,32.101]));
    expect(mockPositions).toHaveBeenCalledTimes(before+1);
    // End the ride: its screen-native source/layers must leave the retained map,
    // with no lingering ViewAnnotation manager or gesture-dependent FPS commits.
    await v.rerender(<OpenFreeMap userLocation={fix} showHeading center={fix} zoom={13} cameraMode="explore"/>);
    expect(mockSources.has('loba-guidance')).toBe(false);
    const cameraBefore=mockCamera.mock.calls.length, updates=mockPositions.mock.calls.length;
    const rendersAfterEnd=mockMapRenders.mock.calls.length;
    for(let i=0;i<20;i++){
      const e={nativeEvent:{center:[35+i/100,32.4],zoom:13,userInteraction:true}} as never;
      await act(()=>mockMap.onRegionWillChange?.(e));
      await act(()=>mockMap.onRegionDidChange?.(e));
    }
    expect(mockPositions).toHaveBeenCalledTimes(updates);
    expect(mockCamera).toHaveBeenCalledTimes(cameraBefore);
    expect(mockMapRenders).toHaveBeenCalledTimes(rendersAfterEnd);
    expect(mockBitmap).not.toHaveBeenCalled();
  } finally {await v?.unmount();spy.mockRestore();}
});
test('Home ignores bus marker taps when live zoom has faded them out', async () => {
  const originalGet = TurboModuleRegistry.get;
  const registry = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : originalGet(name));
  try {
    const onSelectStop = jest.fn();
    const bus: MapStop = {id: 'bus', name: 'Example stop', stationMode: 'bus', coordinates: [34.8, 32.1]};
    await render(<OpenFreeMap zoom={14.5} stops={[bus]} onViewportChange={jest.fn()} onSelectStop={onSelectStop}/>);
    const tap = () => mockSources.get('loba-stations')?.onPress?.({
      nativeEvent: {features: [{geometry: {type: 'Point', coordinates: bus.coordinates}, properties: {stationId: bus.id}}]},
      stopPropagation: jest.fn(),
    });
    await act(() => {
      mockMap.onRegionIsChanging?.({nativeEvent: {zoom: 14.25}} as never);
      tap();
    });
    expect(onSelectStop).not.toHaveBeenCalled();
    await act(() => {
      mockMap.onRegionIsChanging?.({nativeEvent: {zoom: 14.375}} as never);
      tap();
    });
    expect(onSelectStop).toHaveBeenCalledWith(bus.id);
  } finally {
    registry.mockRestore();
  }
});


test('centering a line stop sends no zoom or bearing update to the native camera', async () => {
  const get = TurboModuleRegistry.get;
  const registry = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} as never : get(name));
  try {
    const view = await render(<OpenFreeMap center={[34.8, 32.1]} zoom={12} animateCamera />);
    await act(() => mockMap.onDidFinishLoadingMap?.({} as never));
    await view.rerender(<OpenFreeMap center={[34.9, 32.2]} zoom={12} animateCamera cameraMode="pan" recenterKey={1} />);
    expect(mockCamera).toHaveBeenLastCalledWith({center: [34.9, 32.2], duration: 320});
  } finally {
    mockCamera.mockClear();
    registry.mockRestore();
  }
});
