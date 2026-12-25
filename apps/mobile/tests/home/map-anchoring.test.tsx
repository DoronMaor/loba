import {act,render} from '@testing-library/react-native';
import {TurboModuleRegistry} from 'react-native';
import {OpenFreeMap} from '@/features/home/components/open-free-map';
import type {MapStop} from '@/features/home/lib/open-free-map-config';
import type {MapPoint} from '@/features/home/lib/location-motion';
import type {ComponentProps} from 'react';
import type {Map as MapView} from '@maplibre/maplibre-react-native';

let mockMap:ComponentProps<typeof MapView>;
type Source = {id:string;data:unknown;animatedProps?:{data:string};onPress?:(event:unknown)=>void};
const mockSources = new Map<string, Source>();
const mockInitialBounds = [34.7, 32, 34.9, 32.2];
const mockGetBounds = jest.fn(async () => mockInitialBounds);
const mockProjected=jest.fn(()=>null), mockPositions=jest.fn(), mockMapRenders=jest.fn(), mockBitmap=jest.fn(()=>null), mockCamera=jest.fn();
jest.mock('react-native-reanimated',()=>({
  ...require('../helpers/motion-mock'),__esModule:true,default:{createAnimatedComponent:(c:unknown)=>c},cancelAnimation:jest.fn(),
  useSharedValue:(value:number)=>require('react').useRef({value}).current,
  useAnimatedProps:(f:()=>{data:string})=>{const props=f();mockPositions(props.data);return props;},
  Easing:{linear:(n:number)=>n},
}));
jest.mock('@/features/home/hooks/use-device-heading',()=>({useDeviceHeading:()=>45}));
jest.mock('@/animations/motion-preferences',()=>({useReducedMotion:()=>false}));
jest.mock('@/features/home/lib/open-free-map-config',()=>({
  ...jest.requireActual('@/features/home/lib/open-free-map-config'),getNativeThemedMapStyle:async()=>'test-style',
}));
jest.mock('@maplibre/maplibre-react-native',()=>{
  const React=require('react');
  return {
    Map:React.forwardRef((p:ComponentProps<typeof MapView>, ref: unknown) => {
      React.useImperativeHandle(ref, () => ({getBounds: mockGetBounds}));
      mockMapRenders();
      mockMap = p;
      return p.children;
    }),
    Marker:()=>mockProjected(),ViewAnnotation:()=>mockBitmap(),
    GeoJSONSource:(p:Source&{children:React.ReactNode})=>{mockSources.set(p.id,p);const prev=React.useRef(undefined);if (p.id==='loba-current-location' && p.data!==prev.current){mockPositions(p.data);prev.current=p.data;} React.useEffect(()=>()=>{mockSources.delete(p.id);},[p.id]);return p.children;},
    Images:()=>null,Layer:()=>null,Camera:({ref}:{ref:unknown})=>{
      React.useImperativeHandle(ref,()=>({jumpTo:mockCamera,easeTo:mockCamera}));return null;
    },
  };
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
    selectedStopId="a" onSelectStop={select} onExplore={explore} onViewportSettled={viewport} center={fix} zoom={13} cameraMode="explore"/>;
  let v;
  try {
    v=await render(ui(fix));
    await act(()=>mockMap.onDidFinishLoadingMap?.({} as never));
    expect(viewport).toHaveBeenCalledWith(mockInitialBounds);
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
      const e={nativeEvent:{center:[35+i/100,32.4],bounds,zoom:13+i,userInteraction:true}} as never;
      await act(()=>mockMap.onRegionWillChange?.(e));
      await act(()=>mockMap.onRegionDidChange?.(e));
      expect(viewport).toHaveBeenLastCalledWith(bounds);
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
