import {createStationCatalog,catalogTTL,sampleCatalogKey,type RegionCatalog} from '@/services/transit/station-catalog-cache';
import {stationCatalog,transitApi} from '@/services/transit/transit';
import {homeTransit} from '@/features/home/api/home-transit';
import {transitReader} from '@/services/transit/transit-reader';
import {stationCacheStorage} from '@/services/transit/station-cache-storage';
const fixture:RegionCatalog={
 markers:[{id:'central',name:'Marker',stationMode:'bus',coordinates:[35,31]}],
 stations:[{id:'central',name:'Terminal',number:'123',mode:'bus',minutes:0,coordinates:[35,31],detail:'Terminal',lineIds:['51']}],
 lines:[{id:'51',from:'Terminal',to:'End',color:'#123456',mode:'bus',operator:'Sample',stopIds:['central']}],
};
test('coalesces cold loads; offline hit until exact expiry and never in a different region',async()=>{
 let raw:string|null=null,time=100;
 const storage={read:jest.fn(async()=>raw),write:jest.fn(async(x:string)=>{raw=x})};
 let deliver!:(v:RegionCatalog)=>void;
 const provider=jest.fn(()=>new Promise<RegionCatalog>(r=>{deliver=r}));
 const cold=createStationCatalog('region-A',storage,provider,()=>time);
 await cold.hydrate(); expect(provider).not.toHaveBeenCalled();
 const a=cold.load(),b=cold.load();await Promise.resolve();deliver(fixture);
 expect(await a).toBe(await b);expect(provider).toHaveBeenCalledTimes(1);
 const offline=jest.fn(async():Promise<RegionCatalog>=>{throw Error('offline')});
 const warm=createStationCatalog('region-A',storage,offline,()=>time);
 time+=catalogTTL-1;
 expect((await warm.load()).byLine.get('51')?.stopIds).toEqual(['central']);
 expect(storage.write).toHaveBeenCalledTimes(1); expect(offline).not.toHaveBeenCalled();
 await expect(createStationCatalog('region-B',storage,offline,()=>time).load()).rejects.toThrow('offline');
 time++;expect(warm.peek()).toBeUndefined();await expect(warm.load()).rejects.toThrow('offline');
});
test.each(['garbage','{}',JSON.stringify({version:1,key:'region',fetched:1,data:{...fixture,stations:[]}})])('damaged catalog regenerates',async raw=>{
 const provider=jest.fn(async()=>fixture);
 const cache=createStationCatalog('region',{read:async()=>raw,write:async()=>{}},provider,()=>10);
 expect((await cache.load()).byStop.get('central')?.name).toBe('Terminal');expect(provider).toHaveBeenCalledTimes(1);
});
test('Home, station and full line use hydrated identities; live board is queried separately',async()=>{
 const read=jest.spyOn(stationCacheStorage,'read').mockResolvedValue(JSON.stringify({version:1,key:sampleCatalogKey,fetched:Date.now(),data:fixture}));
 const write=jest.spyOn(stationCacheStorage,'write').mockResolvedValue();
 const live=jest.spyOn(transitApi,'getStationPreview');
 try{
  await stationCatalog.hydrate();
  expect((await homeTransit.nearby('sample-area')).stations[0].name).toBe('Marker');
  expect(transitApi.getStation('central')?.name).toBe('Terminal');
  expect((await transitReader.getLineDirection('51','forward'))?.stops.map(s=>s.name)).toEqual(['Terminal']);
  expect((await homeTransit.preview('central'))?.departures.length).toBeGreaterThan(0);
  await homeTransit.preview('central');expect(live).toHaveBeenCalledTimes(2);
  expect(write).not.toHaveBeenCalled();expect(read).toHaveBeenCalledTimes(1);
 }finally{read.mockRestore();write.mockRestore();live.mockRestore();}
});

test('successful refresh replaces expired names; full storage does not break session hits',async()=>{
 let now=0;
 const source=jest.fn(async()=>fixture);
 const cache=createStationCatalog('a',{read:async()=>null,write:async()=>{throw Error('full')}},source,()=>now);
 expect((await cache.load()).byStop.get('central')?.name).toBe('Terminal');
 now=catalogTTL;
 source.mockResolvedValueOnce({...fixture,stations:[{...fixture.stations[0],name:'Updated terminal'}]});
 expect((await cache.load()).byStop.get('central')?.name).toBe('Updated terminal');
 await cache.load();expect(source).toHaveBeenCalledTimes(2);
});
