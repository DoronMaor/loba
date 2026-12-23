import type { RecordStorage } from '../../lib/storage/local-record';
async function file(){const { File,Paths }=await import('expo-file-system');return new File(Paths.cache,'loba-public-stations-v1.json');}
export const stationCacheStorage:RecordStorage={
  async read(){const f=await file();return f.exists&&f.size<=512_000?f.text():null;},
  async write(data){const f=await file();if(!f.exists)f.create();f.write(data);},
};
