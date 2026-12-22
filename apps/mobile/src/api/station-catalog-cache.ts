// One bounded public feed partition per repository; no rider position or query history.
import { record, type RecordStorage } from './local-record';
import type { TransportMode } from './transport-mode';

export const catalogTTL = 2 * 60 * 60 * 1000;
export const sampleCatalogKey = 'sample:rehovot-home-and-linked-transit:v1';
export type CatalogStation = {id:string; name:string; coordinates:[number,number]; mode:TransportMode;
  number:string; detail:string; minutes:number; lineIds:string[]};
export type CatalogLine = {id:string; from:string; to:string; mode:TransportMode; operator:string; color:string; stopIds:string[]};
export type CatalogMarker = {id:string; name:string; coordinates:[number,number]; stationMode:TransportMode};
export type RegionCatalog = {markers:CatalogMarker[]; stations:CatalogStation[]; lines:CatalogLine[]};
const text=(s:unknown):s is string => typeof s==='string' && s.length>0 && s.length<=256;
const mode=(x:unknown)=>x==='bus'||x==='train'||x==='lightRail';
const point=(p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
const list=(x:unknown):x is unknown[]=>Array.isArray(x)&&x.length<=512;
const ids=(x:unknown)=>list(x)&&x.every(text);
function valid(x:unknown):x is RegionCatalog {
  if (!record(x)||!list(x.stations)||!list(x.lines)||!list(x.markers)) return false;
  if(!x.stations.length||!x.markers.length||!x.lines.length)return false;
  const stations=new Set<string>(), lines=new Set<string>(), pins=new Set<string>();
  for(const s of x.stations) {
    if(!record(s)||!text(s.id)||stations.has(s.id)||!text(s.name)||!text(s.number)||!text(s.detail)||!point(s.coordinates)||!mode(s.mode)||
      typeof s.minutes!=='number'||!Number.isFinite(s.minutes)||!ids(s.lineIds)) return false;
    stations.add(s.id);
  }
  for(const l of x.lines) {
    if(!record(l)||!text(l.id)||lines.has(l.id)||!text(l.from)||!text(l.to)||!text(l.operator)||!text(l.color)||!mode(l.mode)||
      !list(l.stopIds)||!l.stopIds.every(s=>text(s)&&stations.has(s))) return false;
    lines.add(l.id);
  }
  for(const s of x.stations as CatalogStation[]) if(!s.lineIds.every(id=>lines.has(id)))return false;
  for(const p of x.markers) {
    if(!record(p)||!text(p.id)||pins.has(p.id)||!stations.has(p.id)||!text(p.name)||!point(p.coordinates)||!mode(p.stationMode))return false;
    pins.add(p.id);
  }
  return true;
}
export function createStationCatalog(key:string, storage:RecordStorage, fetchCatalog:()=>Promise<RegionCatalog>, now=Date.now) {
  type Snapshot={data:RegionCatalog; fetched:number; expiresAt:number; byStop:Map<string,CatalogStation>; byLine:Map<string,CatalogLine>};
  let current:Snapshot|undefined, reading:Promise<void>|undefined, loading:Promise<Snapshot>|undefined;
  const build=(data:RegionCatalog,fetched:number):Snapshot=>({data,fetched,expiresAt:fetched+catalogTTL,
    byStop:new Map(data.stations.map(s=>[s.id,s])),byLine:new Map(data.lines.map(l=>[l.id,l]))});
  const peek=()=>current && current.fetched<=now() && now()<current.expiresAt ? current:undefined;
  function hydrate() {
    return reading ??= (async()=>{
      try {
        const raw=await storage.read(); if(!raw||raw.length>512_000)return;
        const v:unknown=JSON.parse(raw);
        if(record(v)&&v.version===1&&v.key===key&&typeof v.fetched==='number'&&Number.isFinite(v.fetched)&&
          v.fetched<=now()&&now()-v.fetched<catalogTTL&&valid(v.data))current=build(v.data,v.fetched);
      }catch{/* Disposable public catalog: never block on an unreadable cache. */}
    })();
  }
  async function load(): Promise<Snapshot> {
    await hydrate(); const hit=peek(); if(hit)return hit;
    return loading ??= (async()=>{
      const data=await fetchCatalog();
      if(!valid(data))throw new Error('Station catalog is unavailable');
      const snapshot=build(data,now()); current=snapshot;
      const raw=JSON.stringify({version:1,key,fetched:snapshot.fetched,data});
      if(raw.length<=512_000)try{await storage.write(raw);}catch{/* Read-only/full storage: session cache still works. */}
      return snapshot;
    })().finally(()=>{loading=undefined;});
  }
  return {hydrate,peek,load};
}
