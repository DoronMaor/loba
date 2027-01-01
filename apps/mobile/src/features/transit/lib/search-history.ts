import { Platform } from 'react-native';
import type { BackendLine, BackendStop } from '@/services/api/backend-client';
import type { TransitSearchKind } from '@/services/transit/transit';

export type TransitSearchResult =
  | {kind: 'lines'; id: string; line: BackendLine}
  | {kind: 'stations'; id: string; stop: BackendStop};

type History = Record<TransitSearchKind, TransitSearchResult[]> & {kind: TransitSearchKind};
const key = 'loba-transit-search-v1';

function historyFile() {
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.document, key + '.json');
}

function entries(value: unknown, kind: TransitSearchKind): TransitSearchResult[] {
  if (!Array.isArray(value)) return [];
  return value.filter(item => {
    if (item?.kind !== kind || typeof item.id !== 'string' || !item.id) return false;
    if (kind === 'lines') {
      const line = item.line;
      return line?.id === item.id && typeof line.shortName === 'string' &&
        typeof line.longName === 'string' && typeof line.agencyId === 'string' &&
        (line.agencyName == null || typeof line.agencyName === 'string') &&
        Number.isFinite(line.routeType) && line.distanceMeters == null && line.nearestStopName == null;
    }
    const stop = item.stop;
    return stop?.id === item.id && stop.distanceMeters == null && (stop.city == null || typeof stop.city === 'string') && typeof stop.name === 'string' &&
      (stop.code == null || typeof stop.code === 'string') &&
      Number.isFinite(stop.lat) && Number.isFinite(stop.lon);
  }).slice(0, 8);
}

function readHistory(): History {
  try {
    const file = Platform.OS === 'web' ? null : historyFile();
    const raw = file ? (file.exists ? file.textSync() : null) : localStorage.getItem(key);
    if (raw) {
      const data = JSON.parse(raw);
      return {
        kind: data.kind === 'stations' ? 'stations' : 'lines',
        lines: entries(data.lines, 'lines'),
        stations: entries(data.stations, 'stations'),
      };
    }
  } catch { /* Start empty if the saved record is unavailable or invalid. */ }
  return {kind: 'lines', lines: [], stations: []};
}

let current: History | undefined;
export function searchHistory() {
  return current ??= readHistory();
}

export function rememberSearch(kind: TransitSearchKind, entry?: TransitSearchResult) {
  const next = {...searchHistory(), kind};
  if (entry) {
    const saved = entry.kind === 'lines'
      ? {...entry, line: {...entry.line, distanceMeters: undefined, nearestStopName: undefined}}
      : {...entry, stop: {...entry.stop, distanceMeters: undefined}};
    next[kind] = [saved, ...next[kind].filter(item => item.id !== saved.id)].slice(0, 8);
  }
  return saveHistory(next);
}

export function removeRecent(entry: TransitSearchResult) {
  const next = {...searchHistory()};
  next[entry.kind] = next[entry.kind].filter(item => item.id !== entry.id);
  return saveHistory(next);
}

export function clearRecents() {
  return saveHistory({kind: searchHistory().kind, lines: [], stations: []});
}

function saveHistory(next: History) {
  current = next;
  try {
    const raw = JSON.stringify(next);
    if (Platform.OS === 'web') localStorage.setItem(key, raw);
    else {
      const file = historyFile();
      if (!file.exists) file.create();
      file.write(raw);
    }
  } catch { /* Keep session history when storage is unavailable. */ }
  return next;
}
