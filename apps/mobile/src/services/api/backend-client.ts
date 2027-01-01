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
  const configured = process.env.EXPO_PUBLIC_LOBA_API_URL?.replace(/\/+$/, '');
  if (!configured) {
    if (!__DEV__) {
      throw new Error('EXPO_PUBLIC_LOBA_API_URL must be set to an HTTPS URL in release builds.');
    }
    return DEFAULT_API_BASE;
  }
  if (!__DEV__ && !configured.startsWith('https://')) {
    throw new Error('EXPO_PUBLIC_LOBA_API_URL must use https:// in release builds.');
  }
  return configured;
}

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 3000): Promise<T | null> {
  const controller = new AbortController();
  const signal = init?.signal;
  const abort = () => controller.abort();
  if (signal?.aborted) return null;
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const devToken = __DEV__ ? process.env.EXPO_PUBLIC_LOBA_API_TOKEN : undefined;
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(devToken ? { Authorization: `Bearer ${devToken}` } : {}),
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

export type StopRestriction = 'pickup_only' | 'dropoff_only' | 'no_service';
export type BackendLineStop = BackendStop & { noPickup?: boolean; stopSequence?: number; restriction?: StopRestriction };

export interface BackendStop {
  city?: string;
  distanceMeters?: number;
  id: string;
  code?: string;
  name: string;
  lat: number;
  lon: number;
  parentStation?: string;
  mode?: BackendLine['mode'];
}

export interface ScheduledDeparture {
  directionId?: 0 | 1;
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

export type SearchPoint = {lon: number; lat: number};

function searchRequest(signal?: AbortSignal, near?: SearchPoint): RequestInit {
  if (!near) return {signal};
  return {signal, method: 'POST', body: JSON.stringify({lat: near.lat, lon: near.lon})};
}

export interface BackendLine {
  nearestStopName?: string;
  originName?: string;
  originCity?: string;
  terminalName?: string;
  destinationName?: string;
  destinationCity?: string;
  directionId?: number;
  agencyName?: string;
  distanceMeters?: number;
  id: string;
  agencyId: string;
  shortName: string;
  longName: string;
  routeType: number;
  mode: 'bus' | 'rail' | 'light_rail' | 'other';
}

export interface BackendPlace {
  id: string;
  name: string;
  detail: string;
  source: string;
  lat: number;
  lon: number;
  mode?: BackendLine['mode'];
}

export interface BackendItinerary {
  id: string;
  source?: string;
  tradeoffLabel?: string;
  totalSeconds: number;
  walkMeters: number;
  score: number;
  fare?: { currency: string; amountMinor: number; basis: 'sample' | 'estimate' | 'quoted' };
  legs: {
    mode: string;
    routeId?: string;
    routeShortName?: string;
    headsign?: string;
    fromStopId?: string;
    toStopId?: string;
    fromStopName?: string;
    toStopName?: string;
    stopCount?: number;
    scheduledStart: string;
    estimatedStart: string;
    scheduledEnd: string;
    estimatedEnd: string;
    walkDistanceMeters?: number;
    provenance: 'live' | 'loba_adjusted' | 'schedule';
  }[];
}

export interface BackendVehicle {
  vehicleId: string;
  operatorId: string;
  routeId: string;
  tripId: string;
  lat: number;
  lon: number;
  bearing: number;
  observedAt: string;
  ingestedAt: string;
  source: string;
  state: 'live' | 'simulated' | 'stale' | 'unavailable';
}

export const backendClient = {
  checkHealth(): Promise<BackendHealth | null> {
    return fetchJson<BackendHealth>(`${getBackendApiBaseUrl()}/health`);
  },
  getTransitStatus(): Promise<TransitStatus | null> {
    return fetchJson<TransitStatus>(`${getBackendApiBaseUrl()}/transit/status`);
  },
  async fetchDepartures(
    stopId: string, date: string | undefined, signal: AbortSignal,
    options?: { routeId?: string; directionId?: 0 | 1 },
  ) {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (options?.routeId) params.set('routeId', options.routeId);
    if (options?.directionId !== undefined) params.set('directionId', String(options.directionId));
    const query = params.size ? '?' + params.toString() : '';
    const board = await fetchJson<DepartureBoard>(
      `${getBackendApiBaseUrl()}/stops/${encodeURIComponent(stopId)}/departures${query}`, { signal }, 8000,
    );
    if (!board) throw new Error('Scheduled departures unavailable');
    return board;
  },
  async fetchStops(
    bbox?: StopBounds, limit = 200, requireResponse = false, signal?: AbortSignal,
    options?: {includeMode?: boolean; railFilter?: 'train' | 'rail'},
  ): Promise<BackendStop[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (bbox) params.set('bbox', bbox.join(','));
    if (options?.includeMode) params.set('includeMode', 'true');
    if (options?.railFilter === 'train') params.set('trainOnly', 'true');
    if (options?.railFilter === 'rail') params.set('railOnly', 'true');
    const res = await fetchJson<{ stops: BackendStop[] }>(`${getBackendApiBaseUrl()}/stops?${params.toString()}`, { signal }, 20000);
    if (requireResponse && !res) throw new Error('Stop data unavailable');
    return res?.stops ?? [];
  },
  async searchStops(query: string, signal: AbortSignal, mode?: 'rail' | 'light_rail', near?: SearchPoint): Promise<BackendStop[]> {
    const params = new URLSearchParams({q: query, limit: '40'});
    if (mode) params.set('mode', mode);
    const response = await fetchJson<{stops: BackendStop[]}>(
      `${getBackendApiBaseUrl()}/stops/search?${params}`, searchRequest(signal, near), 8000,
    );
    if (!Array.isArray(response?.stops)) throw new Error('Station search unavailable');
    return response.stops;
  },
  async fetchLineStops(id: string, signal: AbortSignal) {
    const result = await fetchJson<{directions: {id: number; stops: BackendLineStop[]; shape?: [number, number][]}[]}>(
      `${getBackendApiBaseUrl()}/lines/${encodeURIComponent(id)}/stops`, {signal}, 8000,
    );
    if (!Array.isArray(result?.directions)) throw new Error('Line stops unavailable');
    return result.directions;
  },
  async fetchLines(query = '', limit = 100, signal?: AbortSignal, near?: SearchPoint): Promise<BackendLine[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (query.trim()) params.set('q', query.trim());
    const res = await fetchJson<{ lines: BackendLine[] }>(`${getBackendApiBaseUrl()}/lines?${params.toString()}`, searchRequest(signal, near), 8000);
    if (signal && !Array.isArray(res?.lines)) throw new Error('Line search unavailable');
    return res?.lines ?? [];
  },
  fetchStop(id: string, signal?: AbortSignal): Promise<BackendStop | null> {
    return fetchJson<BackendStop>(`${getBackendApiBaseUrl()}/stops/${encodeURIComponent(id)}`, { signal }, 5000);
  },
  fetchLine(id: string, signal?: AbortSignal): Promise<BackendLine | null> {
    return fetchJson<BackendLine>(`${getBackendApiBaseUrl()}/lines/${encodeURIComponent(id)}`, { signal }, 5000);
  },
  async searchPlaces(query: string, limit = 20, signal?: AbortSignal, near?: SearchPoint): Promise<BackendPlace[] | null> {
    const params = new URLSearchParams({ q: query.trim(), limit: String(limit) });
    const res = await fetchJson<{ places: BackendPlace[] }>(`${getBackendApiBaseUrl()}/places/search?${params}`, searchRequest(signal, near), 5000);
    return Array.isArray(res?.places) ? res.places : null;
  },
  planRoutes(req: {
    originLat: number; originLon: number; destinationLat: number; destinationLon: number;
    departAt?: string; arriveBy?: string; serviceDate?: string; walkingSpeedMps?: number;
    buildingExitSeconds?: number; destinationAccessSeconds?: number;
  }, signal?: AbortSignal): Promise<{ source: string; itineraries: BackendItinerary[]; plannedAt: string } | null> {
    return fetchJson(`${getBackendApiBaseUrl()}/routes/plan`, {
      method: 'POST', body: JSON.stringify(req), signal,
    }, 8000);
  },
  getItinerary(id: string, signal?: AbortSignal): Promise<BackendItinerary | null> {
    return fetchJson<BackendItinerary>(`${getBackendApiBaseUrl()}/itineraries/${encodeURIComponent(id)}`, { signal }, 5000);
  },
  fetchVehicles(bbox?: StopBounds, signal?: AbortSignal): Promise<{
    source: string; status: string; vehicles: BackendVehicle[]; checkedAt: string;
  } | null> {
    const query = bbox ? '?' + new URLSearchParams({ bbox: bbox.join(',') }).toString() : '';
    return fetchJson(`${getBackendApiBaseUrl()}/vehicles${query}`, { signal }, 5000);
  },
};
