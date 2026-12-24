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

export interface BaselineEtaRequest {
  trip_id: string;
  stop_id: string;
  scheduled_at: string;
  official_realtime_at?: string | null;
  observed_delay_seconds?: number | null;
  observation_age_seconds?: number | null;
}

export interface BaselineEtaResponse {
  trip_id: string;
  stop_id: string;
  estimated_at: string | null;
  source: 'official_realtime' | 'loba_adjusted' | 'historical' | 'schedule' | 'unknown';
  fresh: boolean;
  confidence: number;
  model_version: string;
}

const DEFAULT_API_BASE = 'http://127.0.0.1:8080/api/v1';
const DEFAULT_PREDICTION_BASE = 'http://127.0.0.1:8090';

export function getBackendApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_LOBA_API_URL?.replace(/\/+$/, '') || DEFAULT_API_BASE;
}

export function getPredictionBaseUrl(): string {
  return process.env.EXPO_PUBLIC_LOBA_PREDICTION_URL?.replace(/\/+$/, '') || DEFAULT_PREDICTION_BASE;
}

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 3000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
  }
}

export const backendClient = {
  checkHealth(): Promise<BackendHealth | null> {
    return fetchJson<BackendHealth>(`${getBackendApiBaseUrl()}/health`);
  },
  getTransitStatus(): Promise<TransitStatus | null> {
    return fetchJson<TransitStatus>(`${getBackendApiBaseUrl()}/transit/status`);
  },
  fetchBaselineEta(payload: BaselineEtaRequest): Promise<BaselineEtaResponse | null> {
    return fetchJson<BaselineEtaResponse>(`${getPredictionBaseUrl()}/v1/eta/baseline`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
