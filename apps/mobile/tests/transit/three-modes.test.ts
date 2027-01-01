import { loadTestCatalog } from '../helpers/transit-catalog';
import { modeName } from '@/i18n/transport-copy';
import { getJourneyPreview, exitGuidance } from '../../src/services/journey/journey';
import { getLineRide } from '../../src/services/planning/planning';
import { transportColors } from '../../src/services/transit/transport-mode';
import { transitApi } from '../../src/services/transit/transit';
import { rideGuidance, rideIcon } from '../../src/features/journey/lib/ride-guidance';

beforeAll(loadTestCatalog);

const examples = [
  { query: 'אוטובוס 51', line: '51', mode: 'bus', routeId: 'direct', name: 'Bus 51' },
  { query: 'רכבת ישראל', line: 'RE1', mode: 'train', routeId: 'fastest', name: 'Train RE1' },
  { query: 'רכבת קלה', line: 'R1', mode: 'lightRail', routeId: 'recommended', name: 'Light rail R1' },
] as const;

test.each(examples)('$mode survives search, boarding, ride map and exit guidance', async ({ query, line, mode, routeId, name }) => {
  expect(transitApi.search('lines', query)).toContainEqual(expect.objectContaining({ id: line, mode, color: transportColors[mode] }));
  const catalog = transitApi.getLine(line)!;
  expect(catalog.mode).toBe(mode);
  const stop = transitApi.getStation(catalog.stops[0].id)!;
  expect(stop.mode).toBe(mode);
  expect(transitApi.getStationPreview(stop.id)?.mode).toBe(mode);
  expect(stop.arrivals.some(row => row.line === line)).toBe(true);
  if (mode !== 'bus') {
    expect(stop.schedule).not.toHaveLength(0);
    expect(stop.schedule.every(row => row.line === line && row.status === 'Scheduled')).toBe(true);
  }
  const journey = (await getJourneyPreview('home', routeId))!;
  const { steps, trip, route } = journey;
  const ride = getLineRide({ id: line, routeId, departure: String(route.departure) });
  expect(ride?.leg.kind).toBe(mode);
  expect(route.geometry.some(s => s.kind === mode)).toBe(true);
  const board = steps.findIndex(s => s.kind === mode && s.action === 'Wait here');
  const rideIndex = steps.findIndex(s => s.kind === mode && s.action === 'Enjoy the ride');
  expect(rideIcon(steps[board])).toBe(mode);
  const guidance = (index: number) => rideGuidance(steps, index, trip.origin, undefined, 'simulated', 390, 380);
  expect(guidance(board).title).toBe('Wait for ' + name);
  expect(guidance(rideIndex).markers.find(m => m.id === 'vehicle')?.guidance).toMatchObject({ icon: mode, label: name, color: transportColors[mode] });
  expect(guidance(rideIndex).route?.sources.itinerary.data.features[0].properties).toMatchObject({ kind: mode, color: transportColors[mode] });
  expect(exitGuidance(steps[rideIndex])).toMatchObject({ kind: mode, line, action: 'Get off next' });
});

test('display names are shared across all rider surfaces in both languages', () => {
  expect(examples.map(({mode}) => [modeName(mode,false), modeName(mode,true)])).toEqual([
    ['Bus','אוטובוס'], ['Train','רכבת'], ['Light rail','רכבת קלה'],
  ]);
});
