import {createStationCatalog} from './station-catalog-cache';
import {stationCacheStorage} from './station-cache-storage';
import { createCatalogIndex } from './catalog-index';
import { modeSearchTerms, transportColors, type TransportMode } from '@/services/transit/transport-mode';
import { colors } from '@/theme/index';
import { backendClient, type BackendLine, type BackendStop } from '../api/backend-client';
import { mockApi } from '../demo/mock-api';

const schedule = [
  { time: '20:42', expected: '20:44', status: '+2 min', line: '51' },
  { time: '20:52', expected: '20:52', status: 'On time', line: '66' },
  { time: '21:02', expected: '21:07', status: '+5 min', line: '82' },
  { time: '21:12', expected: '21:12', status: 'Scheduled', line: '51' },
  { time: '21:24', expected: '21:24', status: 'Scheduled', line: '164' },
  { time: '21:36', expected: '21:36', status: 'Scheduled', line: '25' },
];

type MapPoint = { x: number; y: number };

export type ApproachingBus = {
  id: string;
  color: string;
  position: MapPoint;
  route: MapPoint[];
  destination: string;
  scheduledDeparture: string;
  expectedDeparture: string;
  status: string;
};

export type TransitDeparture = (typeof schedule)[number];

export type { TransportMode } from './transport-mode';
export type TransitSearchKind = 'lines' | 'stations';

interface Line {
  id: string;
  from: string;
  to: string;
  color: string;
  mode?: TransportMode;
  operator?: string;
}

const lines: Line[] = [
  { id: '51', from: 'Petah Tikva', to: 'Tel Aviv', color: colors.bus },
  { id: '66', from: 'Petah Tikva', to: 'Carmelit Terminal', color: colors.bus },
  { id: '82', from: 'Petah Tikva', to: 'Tel Aviv University', color: colors.bus },
  { id: '164', from: 'Bnei Brak', to: 'Rishon LeZion', color: colors.bus },
  { id: '25', from: 'Bnei Brak', to: 'Tel Aviv', color: colors.bus },
  { id: 'R1', from: 'Petah Tikva', to: 'Bat Yam', color: transportColors.lightRail, mode: 'lightRail', operator: 'Dankal' },
  { id: 'RE1', from: 'Herzliya', to: 'Jerusalem Yitzhak Navon', color: transportColors.train, mode: 'train', operator: 'Israel Railways' },
];

interface Stop {
  gtfs?: true;
  coordinates: [number, number];
  id: string;
  name: string;
  detail: string;
  minutes: number;
  number: string;
  mode: TransportMode;
  lineIds: string[];
}

const stops: Stop[] = [];

const homeRailStops: Stop[] = [];

// Catalog rail fixtures have scheduled departures, not vehicle predictions.
function sampleRailSchedule(line: string): TransitDeparture[] {
  return ['20:42', '20:57', '21:12'].map(time => ({ line, time, expected: time, status: 'Scheduled' }));
}

const vehicles = [
  { id: '1032', next: 'Geha Junction', nextStopId: 'geha', status: '+5 min', stop: 19, speed: 21, observationAgeSeconds: 8 },
  { id: '1048', next: 'Beilinson Hospital', nextStopId: 'beilinson', status: 'On time', stop: 12, speed: 34, observationAgeSeconds: 4 },
  { id: '1051', next: 'Pinsker / Rothschild', nextStopId: 'rothschild', status: '+2 min', stop: 3, speed: 18, observationAgeSeconds: 12 },
];

const arrivals = [
  { line: '51', name: 'Tel Aviv Central Station', via: 'Geha · Azrieli', minutes: 2, next: 12 },
  { line: '66', name: 'Carmelit Terminal', via: 'Bnei Brak · Ramat Gan', minutes: 6, next: 16 },
  { line: '82', name: 'Tel Aviv University', via: 'Geha · University', minutes: 9, next: 22 },
];

const oppositeArrivals = [
  { line: '51', name: 'Petah Tikva Central Station', via: 'Jabotinsky · Pinsker', minutes: 5, next: 15 },
  { line: '66', name: 'Petah Tikva Central Station', via: 'Bnei Brak · Beilinson', minutes: 8, next: 18 },
];

const oppositeDestinations = [
  { name: 'Petah Tikva', detail: 'Pinsker · Central Station', lines: ['51', '66'], minutes: 5 },
];

const destinations = [
  { name: 'Tel Aviv', detail: 'Azrieli · Carmelit · University', lines: ['51', '66', '82'], minutes: 6 },
  { name: 'Ramat Gan', detail: 'Bursa · Jabotinsky', lines: ['66', '51'], minutes: 6 },
  { name: 'Bnei Brak', detail: 'Geha · City center', lines: ['82', '25'], minutes: 9 },
];

type SearchLine = ReturnType<typeof lineResult>;
type SearchStation = ReturnType<typeof stationResult>;
export type TransitSearchResult = SearchLine | SearchStation;

const recentIds: Record<TransitSearchKind, string[]> = { lines: [], stations: [] };

function lineResult(line: Line) {
  return { ...line, kind: 'lines' as const, mode: line.mode ?? 'bus', operator: line.operator ?? 'Dan' };
}

const linesById = new Map(lines.map(line => [line.id, line]));

function stationResult(stop: Stop) {
  return {
    id: stop.id, kind: 'stations' as const, name: stop.name, number: stop.number, mode: stop.mode,
    lines: stop.lineIds.flatMap((id) => {
      const line = linesById.get(id);
      return line ? [{ id, color: line.color }] : [];
    }),
  };
}

// Demand-load each immutable feed index, never during an unrelated Home launch.
function once<T>(build: () => T) {
  let result: T | undefined;
  return () => result ??= build();
}
// Search-only aliases for the generated catalog, not replacements for the signed names.
const sampleLineTerms: Record<string, string> = {
  '51': 'פתח תקווה תל אביב דן', '66': 'פתח תקווה מסוף כרמלית דן',
  '82': 'פתח תקווה אוניברסיטת תל אביב דן', '164': 'בני ברק ראשון לציון דן',
  '25': 'בני ברק תל אביב דן', R1: 'פתח תקווה בת ים דנקל',
  RE1: 'הרצליה ירושלים יצחק נבון רכבת ישראל',
};
const sampleStationTerms: Record<string, string> = {
  central: 'תחנה מרכזית', rothschild: 'פינסקר רוטשילד', jabotinsky: 'ז׳בוטינסקי זבוטינסקי רוטשילד',
  beilinson: 'בית חולים בילינסון', geha: 'צומת גהה', azrieli: 'מרכז עזריאלי',
  'savidor-rail': 'תל אביב סבידור מרכז', 'hashalom-rail': 'תל אביב השלום',
  'geha-light-rail': 'גהה רכבת קלה', 'shaul-light-rail': 'שאול המלך',
};
const catalog = {
  lines: once(() => createCatalogIndex(lines.map(lineResult), entry =>
    [entry.id, entry.from, entry.to, entry.operator, sampleLineTerms[entry.id] ?? '', modeSearchTerms[entry.mode]])),
  stations: once(() => createCatalogIndex(stops.map(stationResult), entry =>
    [entry.name, entry.number, sampleStationTerms[entry.id] ?? '', modeSearchTerms[entry.mode], ...entry.lines.map(line => line.id)])),
};

const serviceDayFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
});
export function getTransitServiceDay(now = new Date()) {
  const parts = serviceDayFormatter.formatToParts(now);
  const read = (type: 'year' | 'month' | 'day') => parts.find((part) => part.type === type)?.value;
  return [read('year'), read('month'), read('day')].join('-');
}

// Rolling sample service. The fixture's predicted delay applies only to the
// nearest forward run. Later runs and untracked directions are schedule-only.
const serviceClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function displayTime(minutes: number) {
  const value = (minutes + 1440) % 1440;
  return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
}

function sampleMarkers() {
    return [
      ...mockApi.getHomeMap().flatMap((pin) => {
        const station = stops.find(({ id }) => id === pin.id);
        return station ? [{ ...pin, stationMode: station.mode }] : [];
      }),
      ...homeRailStops.map(({ id, name, coordinates, mode }) => ({ id, name, coordinates, stationMode: mode })),
    ];
  }
function mapBackendMode(mode: BackendLine['mode']): TransportMode {
  if (mode === 'rail') return 'train';
  if (mode === 'light_rail') return 'lightRail';
  return 'bus';
}

export function mapBackendStop(stop: BackendStop): Stop {
  return {
    gtfs: true,
    id: stop.id,
    name: stop.name || stop.id,
    detail: stop.code ? `Stop ${stop.code}` : 'Israel GTFS',
    minutes: 0,
    number: stop.code || stop.id,
    mode: mapBackendMode(stop.mode ?? 'bus'),
    coordinates: [stop.lon, stop.lat],
    lineIds: [],
  };
}

// Fetches real Israeli GTFS stations and lines from the Loba backend (/api/v1/stops, /api/v1/lines).
export const stationCatalog = createStationCatalog('mot-israel-gtfs-v3', stationCacheStorage, async () => {
  const [backendStops, backendLines] = await Promise.all([
    backendClient.fetchStops([34.2, 29.4, 35.9, 33.4], 40000),
    backendClient.fetchLines('', 200),
  ]);
  const mappedStations = backendStops.map(mapBackendStop);
  const seenLines = new Set<string>();
  const mappedLines = backendLines.flatMap((l) => {
    const id = l.id;
    if (!id || seenLines.has(id)) return [];
    seenLines.add(id);
    const mode = mapBackendMode(l.mode);
    const parts = (l.longName || '').split(/<->|-/).map((p) => p.trim()).filter(Boolean);
    const from = parts[0] || l.shortName || id;
    const to = parts[parts.length - 1] || from;
    return [{
      id,
      from,
      to,
      color: mode === 'train' ? transportColors.train : mode === 'lightRail' ? transportColors.lightRail : colors.bus,
      mode,
      operator: l.agencyId || 'MOT',
      stopIds: [] as string[],
    }];
  });
  return {
    markers: mappedStations.map(({ id, name, coordinates, mode }) => ({
      id,
      name,
      coordinates: [coordinates[0], coordinates[1]] as [number, number],
      stationMode: mode,
    })),
    stations: mappedStations,
    lines: mappedLines,
  };
});

export const transitApi = {
  getHomeStations: sampleMarkers,
  getLinePassages(lineId: string, stopId: string, reverse = false, now = new Date()): TransitDeparture[] {
    const line = transitApi.getLine(lineId);
    const stop = line?.stops.find((item) => item.id === stopId);
    if (!line || !stop) return [];
    const [hour, minute] = serviceClock.format(now).split(':').map(Number);
    const current = hour * 60 + minute;
    const offset = reverse ? line.stops[line.stops.length - 1].minutes - stop.minutes
      : stop.minutes - line.stops[0].minutes;
    const arrival = (reverse ? oppositeArrivals : arrivals).find((item) => item.line === lineId);
    const interval = arrival ? arrival.next - arrival.minutes : 15;
    const prediction = !reverse && arrival ? schedule.find((row) => row.line === lineId && row.status !== 'Scheduled') : undefined;
    const delay = Number.parseInt(prediction?.status ?? '', 10) || 0;
    const anchor = offset + (arrival?.minutes ?? 0) - delay;
    const first = anchor + Math.ceil((current - delay - anchor) / interval) * interval;
    return Array.from({ length: 4 }, (_, i) => {
      const time = first + i * interval;
      return { line: lineId, time: displayTime(time), expected: displayTime(time + (i === 0 ? delay : 0)),
        status: i === 0 && prediction ? prediction.status : 'Scheduled' };
    });
  },
  getStationApproachingBuses(id: string, elapsedSeconds = 0): ApproachingBus[] {
    const mapStop = mockApi.getHomeMap().find((stop) => stop.id === id);
    const stop = stops.find((entry) => entry.id === id);
    if (!mapStop || stop?.mode !== 'bus') return [];

    const station = { x: parseFloat(mapStop.x), y: parseFloat(mapStop.y) };
    const busLines = lines.filter((line) => (line.mode ?? 'bus') === 'bus' && stop.lineIds.includes(line.id));
    return busLines.map((line, index) => {
      const offset = index - (busLines.length - 1) / 2;
      const approachY = station.y + (station.y < 32 ? 18 : -21);
      const start = { x: 50 + offset * 19, y: approachY + offset * 4 };
      const turn = { x: station.x + (50 - station.x) * 0.28 + offset * 4, y: approachY + (station.y - approachY) * 0.58 };
      const progress = ((elapsedSeconds + index * 7 + 3) % 34) / 34;
      const firstLeg = progress < 0.55;
      const from = firstLeg ? start : turn;
      const to = firstLeg ? turn : station;
      const fraction = firstLeg ? progress / 0.55 : (progress - 0.55) / 0.45;
      const position = {
        x: from.x + (to.x - from.x) * fraction,
        y: from.y + (to.y - from.y) * fraction,
      };
      const departure = schedule.find((entry) => entry.line === line.id);
      return {
        id: line.id, color: line.color, destination: line.to, position,
        route: firstLeg ? [position, turn, station] : [position, station],
        scheduledDeparture: departure?.time ?? 'Unavailable',
        expectedDeparture: departure?.expected ?? 'Unavailable',
        status: departure?.status ?? 'Unavailable',
      };
    });
  },
  getStationPreview(id: string) {
    const station = transitApi.getStation(id);
    if (!station) return undefined;
    const departures = [...station.arrivals].sort((first, second) => first.minutes - second.minutes).slice(0, 2)
      .map((entry) => ({
        line: entry.line, destination: entry.name, minutes: entry.minutes,
        color: lines.find((line) => line.id === entry.line)?.color ?? colors.accent,
      }));
    return { id: station.id, name: station.name, number: station.number, mode: station.mode, departures };
  },
  getStationTimetable(id: string, serviceDay: string, opposite = false, lineId?: string): TransitDeparture[] {
    return stationTimetable(transitApi.getStation(id, opposite), getTransitServiceDay(), serviceDay, lineId);
  },
  search(kind: TransitSearchKind, query: string): TransitSearchResult[] {
    return catalog[kind]().search(query);
  },
  getRecentSearches(kind: TransitSearchKind): TransitSearchResult[] {
    if (!recentIds[kind].length) return [];
    const index = catalog[kind]().byId;
    return recentIds[kind].flatMap(id => { const item = index.get(id); return item ? [item] : []; });
  },
  rememberSearch(kind: TransitSearchKind, id: string): void {
    if (!catalog[kind]().byId.has(id)) return;
    recentIds[kind] = [id, ...recentIds[kind].filter(recent => recent !== id)].slice(0, 8);
  },
  listLines(query: string) {
    const index = catalog.lines();
    return query.trim() ? index.search(query) : Array.from(index.byId.values());
  },
  getLine(id: string) {
    const cache=stationCatalog.peek();
    const line=cache ? cache.byLine.get(id) : linesById.get(id);
    if(!line)return;
    const linked=cache?.byLine.get(id);
    const lineStops=linked && cache ? linked.stopIds.map(stop=>cache.byStop.get(stop)!) : stops.filter(stop=>stop.lineIds.includes(id));
    const rail=!!line.mode && line.mode!=='bus';
    return {...lineResult(line),stops:lineStops,vehicles:rail?[]:vehicles,schedule:rail?sampleRailSchedule(id):schedule};
  },
  getStation(id: string, opposite = false, stop?: Stop) {
    const cache=stationCatalog.peek();
    const station = stop ?? (cache ? cache.byStop.get(id) : stops.find((entry) => entry.id === id) ?? homeRailStops.find((entry) => entry.id === id));
    if (!station) return undefined;
    const stationLines = station.lineIds.flatMap((lineId) => {const line=cache?cache.byLine.get(lineId):linesById.get(lineId);return line?[line]:[];});
    const real = 'gtfs' in station && station.gtfs === true;
    const stationArrivals = real ? [] : station.mode === 'bus'
      ? (opposite ? oppositeArrivals : arrivals).filter((entry) => station.lineIds.includes(entry.line))
      : stationLines.map((line) => ({ line: line.id, name: opposite ? line.from : line.to, via: station.name, minutes: 6, next: 21 }));
    return {
      ...station,
      gtfs: real,
      // The feed has a station identity, but no verified boarding point for the return direction.
      boardingStopNumber: opposite ? null : station.number,
      arrivals: stationArrivals,
      destinations: real ? [] : station.mode === 'bus' ? (opposite ? oppositeDestinations : destinations) : stationLines.map((line) => ({ name: opposite ? line.from : line.to, detail: station.name, lines: [line.id], minutes: 6 })),
      schedule: opposite || real ? [] : station.mode === 'bus' ? schedule : station.lineIds.flatMap(sampleRailSchedule),
    };
  },
};

export function stationTimetable(station: { schedule: TransitDeparture[]; lineIds: string[] } | undefined,
  today: string, serviceDay: string, lineId?: string): TransitDeparture[] {
  if (!station || !/^\d{4}-\d{2}-\d{2}$/.test(serviceDay) || serviceDay < today) return [];
  const entries = station.schedule.filter(entry => station.lineIds.includes(entry.line) && (!lineId || entry.line === lineId));
  return serviceDay === today ? entries : entries.map(entry => ({ ...entry, expected: entry.time, status: 'Scheduled' }));
}
