import {act,render} from '@testing-library/react-native';
import {useImperativeHandle} from 'react';
import {View} from 'react-native';
import {createPropertyExpression, latest} from '@maplibre/maplibre-gl-style-spec';
import type {MapStop} from '@/features/home/lib/open-free-map-config';
import {clusterLoadedStops, createStationPartition, STATION_CLUSTER_MAX_ZOOM} from '@/features/home/lib/station-source';
import {NativeStationSymbols} from '@/features/home/components/native-station-symbols';
import {getJourneyPreview} from '@/services/journey/journey';
import {journeyMap} from '@/features/journey/lib/ride-guidance';

jest.mock('@/animations/motion-preferences', () => ({useReducedMotion: () => false}));

test('new bus signs fade in at fixed zoom while existing signs keep their opacity', async () => {
  jest.useFakeTimers();
  const layer = jest.fn((_props: {id:string; paint?: Record<string,unknown>}) => null);
  const library = {GeoJSONSource:View, Images:()=>null, Layer:layer} as unknown as typeof import('@maplibre/maplibre-react-native');
  const partition = createStationPartition();
  const signs = (ids: number[]) => <NativeStationSymbols grouped library={library}
    data={partition(ids.map(id => ({...station(id), stationMode:'bus'}))).data}/>;
  function opacity(stationId:string, zoom = 15) {
    const paint = layer.mock.calls.filter(([props]) => props.id === 'loba-station-signs').at(-1)?.[0].paint;
    const expression = createPropertyExpression(paint?.['icon-opacity'], 'icon-opacity', latest.paint_symbol['icon-opacity']);
    if (expression.result !== 'success') throw new Error(JSON.stringify(expression.value));
    return expression.value.evaluate({zoom}, {type:1, properties:{stationId, sprite:'loba-sign-bus'}});
  }
  try {
    const view = await render(signs([1]));
    await act(() => jest.advanceTimersByTime(180));
    await view.rerender(signs([1,2]));
    expect(opacity('2')).toBe(0);
    await act(() => jest.advanceTimersByTime(90));
    expect(opacity('1')).toBe(1);
    expect(opacity('2')).toBeCloseTo(0.5);
    expect(opacity('2', 14.375)).toBeCloseTo(0.25);
    await act(() => jest.advanceTimersByTime(90));
    expect(opacity('2', 14.25)).toBe(0);
    expect(opacity('2', 14.5)).toBe(1);
    await view.rerender(signs([]));
    await view.rerender(signs([2,3]));
    expect(opacity('2')).toBe(1);
    expect(opacity('2', 14.375)).toBeCloseTo(0.5);
    expect(opacity('3')).toBe(0);
    await view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

const station = (index:number):MapStop => ({id:String(index),name:'Station '+index,stationMode:'train',coordinates:[34.8+index/100000,32]});
const vehicle = (x:number):MapStop => ({id:'vehicle', name:'Sample vehicle',busLine:'51',coordinates:[x,32]});

test('Home clusters only cached stops inside the visible area', () => {
  const bounds = [34, 31, 36, 33] as const;
  const singleton: MapStop = {id:'rail', name:'Rail', coordinates:[34.5,32.5], stationMode:'train'};
  const stops: MapStop[] = [
    {id:'a', name:'A', coordinates:[34.0625,32.0625]},
    {id:'b', name:'B', coordinates:[34.1875,32.1875]},
    singleton,
    {id:'outside', name:'Outside', coordinates:[37,32]},
    {id:'light-a', name:'Light rail A', stationMode:'lightRail', coordinates:[34.0625,32.0625]},
    {id:'light-b', name:'Light rail B', stationMode:'lightRail', coordinates:[34.1875,32.1875]},
    {id:'train-in-cell', name:'Train', stationMode:'train', coordinates:[34.0625,32.0625]},
  ];
  expect(clusterLoadedStops([], [...bounds])).toEqual([]);
  expect(clusterLoadedStops(stops, [...bounds])).toEqual([
    expect.objectContaining({clusterCount:2, coordinates:[34.125,32.125], stationMode:'bus'}),
    singleton,
    expect.objectContaining({clusterCount:2, coordinates:[34.125,32.125], stationMode:'lightRail'}),
    stops[6],
  ]);
});

test('1,200 static stations cost one source, zero station views and zero source replacements over 60 vehicle fixes', () => {
  const partition = createStationPartition();
  const rows = Array.from({length:1200},(_,i)=>station(i));
  const first = partition([...rows,vehicle(34.8)]);
  expect(first.data.features).toHaveLength(1200);
  expect(first.markers.map(x=>x.id)).toEqual(['vehicle']);
  let replacements=0;
  for(let i=1;i<=60;i++) {
    const next=partition([...rows,vehicle(34.8+i/100000)]);
    if(next.data!==first.data) replacements++;
    expect(next.markers[0].coordinates[0]).toBe(34.8+i/100000);
  }
  expect(replacements).toBe(0);
  expect(partition(rows.map(row=>({...row}))).data).toBe(first.data);
  const updated = rows.map((row,i)=>i===0 ? {...row,coordinates:[35,32] as [number,number]} : row);
  expect(partition(updated).data.features[0].geometry.coordinates).toEqual([35,32]);
});

test('selecting a station keeps the main station source immutable so other markers never flash or re-cluster', () => {
  const partition = createStationPartition();
  const target:MapStop = {...station(0),id:'target',guidance:{icon:'pin',label:'Board',color:'currentColor'}};
  const end:MapStop={...target,id:'destination'};
  const invalid:MapStop={...station(2),coordinates:[NaN,32]};
  const markers = [station(1),station(2),end,target,vehicle(34.8),invalid];
  const unselected = partition(markers);
  const selected = partition(markers,'1');
  expect(selected.data).toBe(unselected.data);
  expect(selected.data.features.map(f=>f.properties.stationId)).toEqual(['1','2']);
  expect(selected.markers.map(m=>m.id)).toEqual(['destination','target','vehicle']);
  expect(selected.selected?.geometry.coordinates).toEqual(station(1).coordinates);
  expect(selected.selected?.properties.iconScale).toBe(1.18);
  expect(partition([...markers],'1').selected).toBe(selected.selected);
});

test('MapLibre station source batches stations, keeps selected overlay mounted, suppresses map tap, and opens clusters at expansion zoom', async () => {
  const rows=Array.from({length:1200},(_,i)=>station(i));
  const data=createStationPartition()(rows).data;
  const select=jest.fn(), expand=jest.fn(), tapHandled=jest.fn(), getZoom=jest.fn().mockResolvedValue(11);
  const source=jest.fn(({ref,children,...p})=>{useImperativeHandle(ref,()=>({getClusterExpansionZoom:getZoom})); return <View>{children}</View>;});
  const {transformStyle} = require('../../node_modules/@maplibre/maplibre-react-native/lib/commonjs/utils/StyleValue.js');
  const {mergeStyleProps} = require('../../node_modules/@maplibre/maplibre-react-native/lib/commonjs/utils/convertStyleSpec.js');
  const layer = jest.fn(({layout, paint}: {layout?: object; paint?: object}) => {
    transformStyle(mergeStyleProps(paint, layout));
    return null;
  });
  const lib={GeoJSONSource:source,Images:()=>null,Layer:layer} as unknown as typeof import('@maplibre/maplibre-react-native');
  await render(<NativeStationSymbols library={lib} data={data} onSelect={select} onExpand={expand} onTapHandled={tapHandled}/>);
  const stationsProps=source.mock.calls.find(([p])=>p.id==='loba-stations')![0];
  expect(source).toHaveBeenCalledTimes(2); // permanent loba-stations + permanent loba-selected-station
  expect(stationsProps.cluster).toBe(true); expect(stationsProps.clusterMaxZoom).toBe(STATION_CLUSTER_MAX_ZOOM);
  expect(stationsProps.hitbox).toEqual({top:24,right:24,bottom:24,left:24});
  expect(layer).toHaveBeenCalledTimes(5); // station signs, cluster, cluster count, selected halo, selected sign
  const stopPropagation=jest.fn();
  const hit=(properties:object)=>stationsProps.onPress({nativeEvent:{features:[{geometry:{type:'Point',coordinates:[34.8,32]},properties}]},stopPropagation});
  await act(()=>hit({stationId:'1'}));
  expect(select).toHaveBeenCalledWith('1');
  await act(async()=>{hit({cluster:true,cluster_id:17});});
  expect(stopPropagation).toHaveBeenCalledTimes(2); expect(tapHandled).toHaveBeenCalledTimes(2);
  expect(select).toHaveBeenCalledTimes(1);
  expect(expand).toHaveBeenCalledWith([34.8,32],11);
});

test('server cluster updates stay visible and retain their exact count and tap action', async () => {
  const data = createStationPartition()([
    {id:'group',name:'1830',coordinates:[34.8,32],clusterCount:1830},
  ]).data;
  const source = jest.fn(({children}: {children: React.ReactNode}) => <View>{children}</View>);
  const layer = jest.fn((_props: {id:string; paint?: Record<string,unknown>}) => null);
  const library = {GeoJSONSource:source, Images:()=>null, Layer:layer} as unknown as typeof import('@maplibre/maplibre-react-native');
  const expand = jest.fn();
  const view = await render(<NativeStationSymbols library={library} data={data}
    grouped onExpandGroup={expand}/>);
  const counts = () => layer.mock.calls.filter(([props]) => props.id === 'loba-station-counts');
  expect(counts()[0][0].paint).not.toHaveProperty('text-opacity');

  const [props] = source.mock.calls[0] as unknown as [{cluster:boolean; onPress:(event:unknown)=>void}];
  expect(props.cluster).toBe(false);
  expect(data.features[0].properties.groupCount).toBe(1830);
  await act(() => props.onPress({nativeEvent:{features:data.features},stopPropagation:jest.fn()}));
  expect(expand).toHaveBeenCalledWith([34.8,32]);
  await view.rerender(<NativeStationSymbols library={library} data={{...data}}
    grouped onExpandGroup={expand}/>);
  expect(counts().at(-1)?.[0].paint).not.toHaveProperty('text-opacity');
});

test('Home keeps train signs larger than light rail and light rail larger than bus', async () => {
  const data = createStationPartition()([station(1)]).data;
  const layer = jest.fn((_props: {id:string; layout?: Record<string,unknown>}) => null);
  const library = {GeoJSONSource:({children}: {children: React.ReactNode}) => <>{children}</>,
    Images:()=>null, Layer:layer} as unknown as typeof import('@maplibre/maplibre-react-native');
  await render(<NativeStationSymbols library={library} data={data} grouped/>);
  const size = layer.mock.calls.find(([props]) => props.id === 'loba-station-signs')?.[0].layout?.['icon-size'];
  const expression = createPropertyExpression(size, 'icon-size', latest.layout_symbol['icon-size']);
  if (expression.result !== 'success') throw new Error(JSON.stringify(expression.value));
  const evaluate = (zoom:number, sprite:string) => expression.value.evaluate({zoom}, {type:1, properties:{sprite, iconScale:1}});
  expect(evaluate(11, 'loba-sign-train')).toBe(1.04);
  expect(evaluate(12.5, 'loba-sign-train')).toBeGreaterThan(evaluate(12.5, 'loba-sign-lightRail'));
  expect(evaluate(12.5, 'loba-sign-lightRail')).toBe(0.95);
  for (const zoom of [11, 12, 12.5, 13.5, 14.5, 18]) {
    const bus = evaluate(zoom, 'loba-sign-bus');
    const lightRail = evaluate(zoom, 'loba-sign-lightRail');
    const train = evaluate(zoom, 'loba-sign-train');
    expect(lightRail).toBeGreaterThan(bus);
    expect(train).toBeGreaterThan(lightRail);
  }
  expect(evaluate(11, 'loba-sign-bus')).toBe(0.88);
});

test('live marker and layout changes reuse the route source, but different focused geometry does not', async () => {
  const {steps,trip}=(await getJourneyPreview('home','recommended'))!;
  const ride=steps.findIndex(s=>s.kind==='bus' && s.action==='Enjoy the ride');
  const active=journeyMap(steps,ride,trip.origin,undefined,'simulated',390,400);
  const hiddenVehicle=journeyMap(steps,ride,trip.origin,undefined,'scheduled',390,280);
  expect(active.markers.some(m=>m.id==='vehicle')).toBe(true);
  expect(hiddenVehicle.markers.some(m=>m.id==='vehicle')).toBe(false);
  expect(hiddenVehicle.route).toBe(active.route);
  expect(journeyMap(steps,ride,trip.origin,undefined,'scheduled',390,280,0).route).not.toBe(active.route);
});
