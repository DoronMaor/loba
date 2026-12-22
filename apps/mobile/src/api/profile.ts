import { profileStorage } from './profile-storage';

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
type Storage = { read(): Promise<string | null>; write(value: string): Promise<void> };
const ids = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === 'string' && !!x))] : [];

// Local mock transport. Serialize read-modify-write so simultaneous line and station saves cannot clobber each other.
export function createProfileRepository(storage: Storage): ProfileRepository {
  let queue: Promise<void> = Promise.resolve();
  async function read(): Promise<RiderProfile> {
    const raw = await storage.read();
    const data = raw ? JSON.parse(raw) : {};
    return { favoriteLines: ids(data?.favoriteLines), favoriteStations: ids(data?.favoriteStations),
      learning: data?.learning === true, walkingPace: null };
  }
  function mutate(change: (p: RiderProfile) => void) {
    const operation = queue.then(async () => {
      const p = await read();
      change(p);
      await storage.write(JSON.stringify(p));
      return p;
    });
    queue = operation.then(() => {}, () => {});
    return operation;
  }
  return {
    getProfile: () => queue.then(read),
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
