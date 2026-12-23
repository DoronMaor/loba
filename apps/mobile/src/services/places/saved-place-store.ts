import { findPin, restorePin, retainPin } from '../../lib/geo/map-pins';
import type { Place } from '@/entities/place';

export const savedPlaceLabels = { home: 'Home', work: 'Work' } as const;
export type SavedPlaceSlot = keyof typeof savedPlaceLabels;
export const savedPlaceSlots: readonly SavedPlaceSlot[] = ['home', 'work'];
export type SavedPlaces = Partial<Record<SavedPlaceSlot, Place>>;

export function createSavedPlaceStore(places: readonly Place[], storage: {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
}) {
  const placeFor = (id: unknown) => places.find(place => place.id === id) ?? findPin(id);
  let ids: Partial<Record<SavedPlaceSlot, string>> = {};
  const releases: Partial<Record<SavedPlaceSlot, () => void>> = {};
  function protect(slot: SavedPlaceSlot, id: string) {
    const release = retainPin(id);
    releases[slot]?.();
    releases[slot] = release;
  }
  let ready: Promise<void> | undefined;
  let pendingWrite = Promise.resolve();
  function load() {
    return ready ??= storage.read().then((data) => {
      const parsed: unknown = data ? JSON.parse(data) : null;
      if (!parsed || typeof parsed !== 'object') return;
      for (const slot of savedPlaceSlots) {
        const entry = (parsed as Record<string, unknown>)[slot];
        const place = entry && typeof entry === 'object' && 'id' in entry && 'coordinates' in entry
          ? restorePin(entry.id, entry.coordinates, 'name' in entry ? entry.name : undefined) : placeFor(entry);
        if (place) { ids[slot] = place.id; protect(slot, place.id); }
      }
    }).catch(() => { /* Invalid or unavailable local storage: keep session state. */ });
  }
  async function get(): Promise<SavedPlaces> {
    await load();
    const result: SavedPlaces = {};
    for (const slot of savedPlaceSlots) {
      const place = placeFor(ids[slot]);
      if (place) result[slot] = { ...place };
    }
    return result;
  }
  async function set(slot: SavedPlaceSlot, id: string) {
    const place = placeFor(id);
    if (!place) return;
    await load();
    protect(slot, place.id);
    ids = { ...ids, [slot]: place.id };
    const content = JSON.stringify(Object.fromEntries(Object.entries(ids).map(([slot, id]) => {
      const pin = findPin(id); return [slot, pin ? { id, coordinates: pin.coordinates, name: pin.name } : id];
    })));
    // Serialize rapid saves; only explicitly saved pins retain coordinates. Never save a browsing trail.
    const write = pendingWrite.then(() => storage.write(content));
    pendingWrite = write.catch(() => {});
    const persisted = await write.then(() => true, () => false);
    return { place: { ...place }, persisted };
  }
  return { get, set };
}
