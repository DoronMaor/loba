import type { Trip } from './index';
import { getJourneyPreview } from './journey';
import type { RouteRequest } from './planning';
import { journeyHistoryStorage } from './journey-history-storage';

type Preview = NonNullable<Awaited<ReturnType<typeof getJourneyPreview>>>;
export type JourneySession = { id: string; routeId: string; source: 'simulated' | 'server'; preview: Preview };
export interface JourneySessions {
  start(destination: string | undefined, route: string | undefined, request: RouteRequest): Promise<JourneySession | undefined>;
  get(id: string): Promise<JourneySession | undefined>;
  subscribe(id: string, onAdvance: () => void): () => void;
  end(id: string, reason: 'completed' | 'cancelled', line?: string): Promise<void>;
  listHistory(): Promise<Trip[]>;
}
export function createGeneratedJourneySessions(storage: typeof journeyHistoryStorage): JourneySessions {
  const sessions = new Map<string, JourneySession>();
  let rows: Trip[] | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  let sequence = 0;
  async function history(): Promise<Trip[]> {
    if (!rows) {
      const json = await storage.read();
      const parsed: unknown = json ? JSON.parse(json) : [];
      if (!Array.isArray(parsed)) throw new Error('Invalid ride history');
      rows = parsed as Trip[];
    }
    return rows;
  }
  return {
    async start(destination, route, request) {
      const preview = await getJourneyPreview(destination, route, request);
      if (!preview) return;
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
      const result = queue.then(async () => {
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
          await storage.write(JSON.stringify(next));
          rows = next;
        }
        sessions.delete(id);
      });
      queue = result.catch(() => undefined);
      return result;
    },
    async listHistory() {
      await queue;
      return (await history()).map(row => ({ ...row, destination: { ...row.destination }, stops: [...row.stops] }));
    },
  };
}
export const journeySessions: JourneySessions = createGeneratedJourneySessions(journeyHistoryStorage);
