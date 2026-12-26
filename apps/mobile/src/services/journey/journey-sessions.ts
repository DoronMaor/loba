import { createWriteQueue } from '../../lib/storage/write-queue';
import { readRecord, record, type RecordStorage } from '../../lib/storage/local-record';
import type { Place } from '@/entities/place';
import type { Trip } from '@/entities/trip';
import { getJourneyPreview } from './journey';
import type { RouteRequest } from '../planning/planning';
import { journeyHistoryStorage } from '../../features/journey/data/journey-history-storage';

type Preview = NonNullable<Awaited<ReturnType<typeof getJourneyPreview>>>;
export type JourneySession = { id: string; routeId: string; source: 'simulated' | 'server'; preview: Preview };
export interface JourneySessions {
  start(destination: string | undefined, route: string | undefined, request: RouteRequest): Promise<JourneySession | undefined>;
  get(id: string): Promise<JourneySession | undefined>;
  subscribe(id: string, onAdvance: () => void): () => void;
  end(id: string, reason: 'completed' | 'cancelled', line?: string): Promise<void>;
  listHistory(): Promise<Trip[]>;
}
function place(v: unknown): v is Place {
  return record(v) && typeof v.id === 'string' && typeof v.name === 'string' && typeof v.detail === 'string';
}
function trip(v: unknown): v is Trip {
  return record(v) && typeof v.id === 'string' && typeof v.line === 'string' && typeof v.origin === 'string' &&
    typeof v.minutes === 'number' && Number.isFinite(v.minutes) && v.minutes >= 0 && place(v.destination) &&
    (v.originPlace === undefined || place(v.originPlace)) && Array.isArray(v.stops) && v.stops.every(s => typeof s === 'string');
}
export function createGeneratedJourneySessions(storage: RecordStorage): JourneySessions {
  const sessions = new Map<string, JourneySession>();
  let rows: Trip[] | undefined;
  const writes = createWriteQueue();
  let preserve = async () => {};
  let sequence = 0;
  async function history(): Promise<Trip[]> {
    if (!rows) {
      const loaded = await readRecord<Trip[]>(storage, [], data => {
        const source = record(data) && data.version === 1 ? data.rides : data;
        const value = Array.isArray(source) ? source.filter(trip) : [];
        return { value, damaged: !Array.isArray(source) || value.length !== source.length };
      });
      rows = loaded.value;
      preserve = loaded.preserve;
    }
    return rows;
  }
  return {
    async start(destination, route, request) {
      const preview = await getJourneyPreview(destination, route, request);
      if (!preview) return;
      if (preview.route.source ? preview.route.source !== 'simulated' : process.env.NODE_ENV !== 'test') return;
      const id = 'generated-' + Date.now().toString(36) + '-' + (++sequence) + '-' + Math.random().toString(36).slice(2, 9);
      const session: JourneySession = { id, routeId: preview.route.id, source: 'simulated', preview };
      sessions.set(id, session);
      return session;
    },
    async get(id) { return sessions.get(id); },
    subscribe(id, onAdvance) {
      const timer = setInterval(() => { if (sessions.has(id)) onAdvance(); }, 5000);
      return () => clearInterval(timer);
    },
    end(id, reason, line) {
      return writes.run(async () => {
        const session = sessions.get(id);
        if (!session) return; // repeated acknowledgement
        if (reason === 'completed') {
          const existing = await history();
          const trip = session.preview.trip;
          // The live plan can contain a precise device fix. History needs labels, not coordinates.
          const next = [{
            id, destination: { id: trip.destination.id, name: trip.destination.name, detail: trip.destination.detail },
            ...(trip.originPlace ? { originPlace: { id: trip.originPlace.id, name: trip.originPlace.name, detail: trip.originPlace.detail } } : {}),
            origin: trip.origin, minutes: trip.minutes, line: line ?? trip.line, stops: [...trip.stops],
          }, ...existing];
          await preserve();
          await storage.write(JSON.stringify({ version: 1, rides: next }));
          preserve = async () => {};
          rows = next;
        }
        sessions.delete(id);
      });
    },
    async listHistory() {
      await writes.settled();
      return (await history()).map(row => ({ ...row, destination: { ...row.destination }, stops: [...row.stops] }));
    },
  };
}
export const journeySessions: JourneySessions = createGeneratedJourneySessions(journeyHistoryStorage);
