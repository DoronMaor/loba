import {act,render} from '@testing-library/react-native';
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

test('selected station, boarding point, destination and current vehicle stay out of clusters; chosen station stays in its own native source', () => {
  const partition = createStationPartition();
  const target:MapStop = {...station(0),id:'target',guidance:{icon:'pin',label:'Board',color:'currentColor'}};
  const end:MapStop={...target,id:'destination'};
  const invalid:MapStop={...station(2),coordinates:[NaN,32]};
  const markers = [station(1),station(2),end,target,vehicle(34.8),invalid];
  const selected = partition(markers,'1');
  expect(selected.data.features.map(f=>f.properties.stationId)).toEqual(['2']);
  expect(selected.markers.map(m=>m.id)).toEqual(['destination','target','vehicle']);
  expect(selected.selected?.geometry.coordinates).toEqual(station(1).coordinates);
  expect(selected.selected?.properties.iconScale).toBe(1.15);
  expect(partition([...markers],'1').selected).toBe(selected.selected);
});

test('MapLibre station source batches one layer, suppresses map tap, and opens clusters at expansion zoom', async () => {
  const rows=Array.from({length:1200},(_,i)=>station(i));
  const data=createStationPartition()(rows).data;
  const select=jest.fn(), expand=jest.fn(), getZoom=jest.fn().mockResolvedValue(11);
  const source=jest.fn(({ref,children,...p})=>{useImperativeHandle(ref,()=>({getClusterExpansionZoom:getZoom})); return <View>{children}</View>;});
  const layer=jest.fn(()=>null);
  const lib={GeoJSONSource:source,Images:()=>null,Layer:layer} as unknown as typeof import('@maplibre/maplibre-react-native');
  await render(<NativeStationSymbols library={lib} data={data} onSelect={select} onExpand={expand}/>);
  const props=source.mock.calls.at(-1)![0];
  expect(source).toHaveBeenCalledTimes(1);
  expect(props.cluster).toBe(true); expect(props.clusterMaxZoom).toBe(STATION_CLUSTER_MAX_ZOOM);
  expect(props.hitbox).toEqual({top:24,right:24,bottom:24,left:24});
  expect(layer).toHaveBeenCalledTimes(3); // station signs, cluster, and cluster count
  const stopPropagation=jest.fn();
  const hit=(properties:object)=>props.onPress({nativeEvent:{features:[{geometry:{type:'Point',coordinates:[34.8,32]},properties}]},stopPropagation});
  await act(()=>hit({stationId:'1'}));
  expect(select).toHaveBeenCalledWith('1');
  await act(async()=>{hit({cluster:true,cluster_id:17});});
  expect(stopPropagation).toHaveBeenCalledTimes(2); expect(select).toHaveBeenCalledTimes(1);
  expect(expand).toHaveBeenCalledWith([34.8,32],11);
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
