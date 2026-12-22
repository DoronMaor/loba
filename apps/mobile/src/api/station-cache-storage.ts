import type { RecordStorage } from './local-record';
const key='loba-public-stations-v1';
export const stationCacheStorage:RecordStorage={
  async read(){return typeof localStorage==='undefined'?null:localStorage.getItem(key);},
  async write(data){if(typeof localStorage!=='undefined')localStorage.setItem(key,data);},
};
