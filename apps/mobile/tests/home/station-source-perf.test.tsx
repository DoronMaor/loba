import {act,render,waitFor} from '@testing-library/react-native';
import {useImperativeHandle} from 'react';
import {View} from 'react-native';
import type {MapStop} from '@/features/home/lib/open-free-map-config';
import {createStationPartition, STATION_CLUSTER_MAX_ZOOM} from '@/features/home/lib/station-source';
import {NativeStationSymbols} from '@/features/home/components/native-station-symbols';
import {getJourneyPreview} from '@/services/journey/journey';
import {journeyMap} from '@/features/journey/lib/ride-guidance';

const station = (index:number):MapStop => ({id:String(index),name:'Station '+index,stationMode:'train',coordinates:[34.8+index/100000,32]});
const vehicle = (x:number):MapStop => ({id:'vehicle', name:'Sample vehicle',busLine:'51',coordinates:[x,32]});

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
  const layer=jest.fn(()=>null);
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

test('server clusters keep their exact count, fade in, and open their area', async () => {
  const data = createStationPartition()([
    {id:'group',name:'1830',coordinates:[34.8,32],clusterCount:1830},
  ]).data;
  const source = jest.fn(({children}: {children: React.ReactNode}) => <View>{children}</View>);
  const layer = jest.fn((_props: {id:string; paint?: Record<string,unknown>}) => null);
  const library = {GeoJSONSource:source, Images:()=>null, Layer:layer} as unknown as typeof import('@maplibre/maplibre-react-native');
  const expand = jest.fn();
  const ui = (animateGroups:boolean) => <NativeStationSymbols library={library} data={data}
    grouped animateGroups={animateGroups} onExpandGroup={expand}/>;
  const view = await render(ui(true));
  const paints = () => layer.mock.calls.filter(([props]) => props.id === 'loba-station-counts').map(([props]) => props.paint);
  expect(paints()[0]).toMatchObject({'text-opacity':0});
  await waitFor(() => expect(paints().at(-1)).toMatchObject({'text-opacity':1,'text-opacity-transition':{duration:160}}));

  const [props] = source.mock.calls[0] as unknown as [{cluster:boolean; onPress:(event:unknown)=>void}];
  expect(props.cluster).toBe(false);
  expect(data.features[0].properties.groupCount).toBe(1830);
  await act(() => props.onPress({nativeEvent:{features:data.features},stopPropagation:jest.fn()}));
  expect(expand).toHaveBeenCalledWith([34.8,32]);
  await view.rerender(ui(false));
  expect(paints().at(-1)).toMatchObject({'text-opacity':1});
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
