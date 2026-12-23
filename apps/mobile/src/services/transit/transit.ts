import {createStationCatalog, sampleCatalogKey} from './station-catalog-cache';
import {stationCacheStorage} from './station-cache-storage';
import { createCatalogIndex } from './catalog-index';
import { modeSearchTerms, transportColors, type TransportMode } from '@/services/transit/transport-mode';
import { colors } from '@/theme/index';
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
  coordinates: [number, number];
  id: string;
  name: string;
  detail: string;
  minutes: number;
  number: string;
  mode: TransportMode;
  lineIds: string[];
}

const stops: Stop[] = [
  { coordinates: [34.8878, 32.0924], id: 'central', name: 'Central Station', detail: 'Origin terminal', minutes: 0, number: '31840', mode: 'bus', lineIds: ['51', '66', '82'] },
  { coordinates: [34.8811, 32.0894], id: 'rothschild', name: 'Pinsker / Rothschild', detail: '0.8 km · 3 min', minutes: 2, number: '31842', mode: 'bus', lineIds: ['51', '66', '82'] },
  { coordinates: [34.8762, 32.0921], id: 'jabotinsky', name: 'Jabotinsky / Rothschild', detail: '1.4 km · 6 min', minutes: 5, number: '31844', mode: 'bus', lineIds: ['51', '66', '164'] },
  { coordinates: [34.8675, 32.0905], id: 'beilinson', name: 'Beilinson Hospital', detail: '2.1 km · 9 min', minutes: 8, number: '31846', mode: 'bus', lineIds: ['51', '66'] },
  { coordinates: [34.8491, 32.0914], id: 'geha', name: 'Geha Junction', detail: '3.8 km · 12 min', minutes: 11, number: '31848', mode: 'bus', lineIds: ['51', '82', '25'] },
  { coordinates: [34.7922, 32.0744], id: 'azrieli', name: 'Azrieli Center', detail: '9.4 km · 30 min', minutes: 21, number: '31850', mode: 'bus', lineIds: ['51', '82', '164'] },
  { coordinates: [34.798, 32.0836], id: 'savidor-rail', name: 'Tel Aviv Savidor Center', detail: 'Tel Aviv', minutes: 0, number: '3700', mode: 'train', lineIds: ['RE1'] },
  { coordinates: [34.7932, 32.0736], id: 'hashalom-rail', name: 'Tel Aviv HaShalom', detail: 'Tel Aviv', minutes: 5, number: '4600', mode: 'train', lineIds: ['RE1'] },
  { coordinates: [34.8487, 32.0911], id: 'geha-light-rail', name: 'Geha Light Rail', detail: 'Bnei Brak', minutes: 0, number: '9120', mode: 'lightRail', lineIds: ['R1'] },
  { coordinates: [34.7895, 32.0791], id: 'shaul-light-rail', name: 'Sha’ul HaMelekh', detail: 'Tel Aviv', minutes: 10, number: '9210', mode: 'lightRail', lineIds: ['R1'] },
];

// Keep these illustrative Home pins separate from catalog stations and real services.
const homeRailStops: Stop[] = [
  { id: 'sample-home-train', name: 'Sample train station', coordinates: [34.8018, 31.8978], mode: 'train',
    detail: 'Sample map', number: '99001', minutes: 0, lineIds: [] },
  { id: 'sample-home-light-rail', name: 'Sample light rail station', coordinates: [34.8208, 31.8883], mode: 'lightRail',
    detail: 'Sample map', number: '99002', minutes: 0, lineIds: [] },
];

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
// This partition contains only the published sample Home markers and their catalog.
export const stationCatalog=createStationCatalog(sampleCatalogKey,stationCacheStorage,async()=>({
  markers:sampleMarkers().map(({id,name,coordinates,stationMode})=>({id,name,coordinates:[coordinates[0],coordinates[1]],stationMode})),
  stations:[...stops,...homeRailStops],
  lines:lines.map(l=>({id:l.id,from:l.from,to:l.to,color:l.color,mode:l.mode??'bus',operator:l.operator??'Dan',
    stopIds:stops.filter(s=>s.lineIds.includes(l.id)).map(s=>s.id)})),
}));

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
  getStation(id: string, opposite = false) {
    const cache=stationCatalog.peek();
    const station = cache ? cache.byStop.get(id) : stops.find((entry) => entry.id === id) ?? homeRailStops.find((entry) => entry.id === id);
    if (!station) return undefined;
    const stationLines = station.lineIds.flatMap((lineId) => {const line=cache?cache.byLine.get(lineId):linesById.get(lineId);return line?[line]:[];});
    const stationArrivals = station.mode === 'bus'
      ? (opposite ? oppositeArrivals : arrivals).filter((entry) => station.lineIds.includes(entry.line))
      : stationLines.map((line) => ({ line: line.id, name: opposite ? line.from : line.to, via: station.name, minutes: 6, next: 21 }));
    return {
      ...station,
      // The feed has a station identity, but no verified boarding point for the return direction.
      boardingStopNumber: opposite ? null : station.number,
      arrivals: stationArrivals,
      destinations: station.mode === 'bus' ? (opposite ? oppositeDestinations : destinations) : stationLines.map((line) => ({ name: opposite ? line.from : line.to, detail: station.name, lines: [line.id], minutes: 6 })),
      schedule: opposite ? [] : station.mode === 'bus' ? schedule : station.lineIds.flatMap(sampleRailSchedule),
    };
  },
};

export function stationTimetable(station: { schedule: TransitDeparture[]; lineIds: string[] } | undefined,
  today: string, serviceDay: string, lineId?: string): TransitDeparture[] {
  if (!station || !/^\d{4}-\d{2}-\d{2}$/.test(serviceDay) || serviceDay < today) return [];
  const entries = station.schedule.filter(entry => station.lineIds.includes(entry.line) && (!lineId || entry.line === lineId));
  return serviceDay === today ? entries : entries.map(entry => ({ ...entry, expected: entry.time, status: 'Scheduled' }));
}
