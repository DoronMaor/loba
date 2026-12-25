import Constants from 'expo-constants';
import { Platform } from 'react-native';

export interface BackendHealth {
  status: string;
  service: string;
  version: string;
  time: string;
}

export interface TransitStatus {
  staticDataset: { status: string; version: string | null };
  realtimeFeeds: Record<string, { mode: string; status: string }>;
  checkedAt: string;
}

function resolveDefaultHost(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') return host;
  }
  return Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
}

const DEFAULT_HOST = resolveDefaultHost();
const DEFAULT_API_BASE = `http://${DEFAULT_HOST}:8080/api/v1`;

export function getBackendApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_LOBA_API_URL?.replace(/\/+$/, '') || DEFAULT_API_BASE;
}

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 3000): Promise<T | null> {
  const controller = new AbortController();
  const signal = init?.signal;
  const abort = () => controller.abort();
  if (signal?.aborted) return null;
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export type StopBounds = [west: number, south: number, east: number, north: number];

export interface BackendStop {
  id: string;
  code?: string;
  name: string;
  lat: number;
  lon: number;
  parentStation?: string;
}

export interface BackendStopCluster {
  id: string;
  count: number;
  lat: number;
  lon: number;
}

export interface ScheduledDeparture {
  tripId: string;
  stopId: string;
  stopSequence: number;
  routeId: string;
  line: string;
  destination: string;
  mode: BackendLine['mode'];
  departureAt: string;
  pickupType: number;
}

export interface DepartureBoard {
  source: 'scheduled';
  status: 'available' | 'unavailable';
  departures: ScheduledDeparture[];
}

export interface BackendLine {
  id: string;
  agencyId: string;
  shortName: string;
  longName: string;
  routeType: number;
  mode: 'bus' | 'rail' | 'light_rail' | 'other';
}

export const backendClient = {
  checkHealth(): Promise<BackendHealth | null> {
    return fetchJson<BackendHealth>(`${getBackendApiBaseUrl()}/health`);
  },
  getTransitStatus(): Promise<TransitStatus | null> {
    return fetchJson<TransitStatus>(`${getBackendApiBaseUrl()}/transit/status`);
  },
  async fetchDepartures(stopId: string, date: string | undefined, signal: AbortSignal) {
    const query = date ? '?' + new URLSearchParams({ date }).toString() : '';
    const board = await fetchJson<DepartureBoard>(
      `${getBackendApiBaseUrl()}/stops/${encodeURIComponent(stopId)}/departures${query}`, { signal }, 8000,
    );
    if (!board) throw new Error('Scheduled departures unavailable');
    return board;
  },
  async fetchStopMap(bounds: StopBounds, signal: AbortSignal) {
    const params = new URLSearchParams({ bbox: bounds.join(','), group: 'true' });
    const result = await fetchJson<{stops: BackendStop[]; clusters: BackendStopCluster[]}>(
      `${getBackendApiBaseUrl()}/stops?${params}`, { signal }, 20000,
    );
    if (!Array.isArray(result?.stops) || !Array.isArray(result.clusters)) throw new Error('Stop data unavailable');
    return result;
  },
  async fetchStops(bbox?: StopBounds, limit = 200, requireResponse = false, signal?: AbortSignal): Promise<BackendStop[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (bbox) params.set('bbox', bbox.join(','));
    const res = await fetchJson<{ stops: BackendStop[] }>(`${getBackendApiBaseUrl()}/stops?${params.toString()}`, { signal }, 20000);
    if (requireResponse && !res) throw new Error('Stop data unavailable');
    return res?.stops ?? [];
  },
  async fetchLines(query = '', limit = 100): Promise<BackendLine[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (query.trim()) params.set('q', query.trim());
    const res = await fetchJson<{ lines: BackendLine[] }>(`${getBackendApiBaseUrl()}/lines?${params.toString()}`, undefined, 8000);
    return res?.lines ?? [];
  },
};
