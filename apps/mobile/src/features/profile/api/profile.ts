import { createWriteQueue } from '../../../lib/storage/write-queue';
import { readRecord, record, type RecordStorage } from '../../../lib/storage/local-record';
import { profileStorage } from '../data/profile-storage';

export type FavoriteKind = 'line' | 'station';
export interface RiderProfile {
  favoriteLines: string[];
  favoriteStations: string[];
  learning: boolean;
  walkingPace: number | null;
}
export interface ProfileRepository {
  getProfile(): Promise<RiderProfile>;
  setFavorite(kind: FavoriteKind, id: string, saved: boolean): Promise<RiderProfile>;
  setLearning(enabled: boolean): Promise<RiderProfile>;
}

const ids = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === 'string' && !!x))] : [];

// Local mock transport. Serialize read-modify-write so simultaneous line and station saves cannot clobber each other.
export function createProfileRepository(storage: RecordStorage): ProfileRepository {
  const writes = createWriteQueue();
  function read() {
    const initial: RiderProfile = { favoriteLines: [], favoriteStations: [], learning: false, walkingPace: null };
    return readRecord(storage, initial, input => {
      const p = record(input) && input.version === 1 ? input.profile : input;
      if (!record(p)) return { value: initial, damaged: true };
      const listsValid = [p.favoriteLines, p.favoriteStations].every(list => Array.isArray(list) && list.every(id => typeof id === 'string' && !!id));
      return { value: { favoriteLines: ids(p.favoriteLines), favoriteStations: ids(p.favoriteStations),
        learning: p.learning === true, walkingPace: null },
        damaged: !listsValid || typeof p.learning !== 'boolean' || p.walkingPace !== null };
    });
  }
  function mutate(change: (p: RiderProfile) => void) {
    return writes.run(async () => {
      const { value: p, preserve } = await read();
      await preserve();
      change(p);
      await storage.write(JSON.stringify({version: 1, profile: p}));
      return p;
    });
  }
  return {
    getProfile: () => writes.settled().then(read).then(r => r.value),
    setFavorite: (kind, id, saved) => mutate(p => {
      if (!id.trim()) throw new Error('Favorite ID is required');
      const key = kind === 'line' ? 'favoriteLines' : 'favoriteStations';
      const list = new Set(p[key]);
      if (saved) list.add(id); else list.delete(id);
      p[key] = [...list];
    }),
    setLearning: enabled => mutate(p => { p.learning = enabled; }),
  };
}

export const profileApi: ProfileRepository = createProfileRepository(profileStorage);
