import { stopTimeline } from '@/features/transit/lib/stop-timeline';
import { gtfsLineService } from '@/services/transit/line-service';

const line = { id: 'id', shortName: '8', longName: 'Demo', agencyId: 'a', routeType: 3, mode: 'bus' as const };
const ride = { fromStopId: 'b', toStopId: 'd', boardAt: '10:00', alightAt: '10:20' };
const sequence = (ids: string) => ids.split('').map((id, i) => ({ id, name: 'Same name', lon: 34 + i / 100, lat: 32 }));
const directions = [{id: 0, stops: sequence('edcba')}, {id: 1, stops: sequence('abcde')}];

test('opens the matching direction and clears the highlight on reversal or search', () => {
  const result = gtfsLineService(line, directions, 'forward', ride);
  expect(result.line.direction).toBe('reverse');
  expect(result.highlight).toMatchObject({board: 1, exit: 3});
  expect(result.line.rideShape).toBeUndefined();
  expect(gtfsLineService(line, directions, 'reverse', ride).highlight).toBeUndefined();
  const search = gtfsLineService(line, directions, 'forward');
  expect(search.highlight).toBeUndefined();
  expect(search.missingContext).toBe(false);
});

test('requires an unambiguous ordered pair and preserves curved geometry', () => {
  const loop = [{id: 0, stops: sequence('abcbde'), shape: [[34,32],[34.03,32],[34.035,32.01],[34.04,32],[34.05,32]] as [number,number][]}];
  expect(gtfsLineService(line, loop, 'forward', ride).missingContext).toBe(true);
  const result = gtfsLineService(line, loop, 'forward', {...ride, stopCount: 1});
  expect(result.highlight).toMatchObject({board: 3, exit: 4});
  expect(result.line.rideShape).toEqual(loop[0].shape.slice(1,4));
  expect(gtfsLineService(line, directions, 'forward', {...ride, toStopId: 'missing'}).missingContext).toBe(true);
});

test('sticky rules group consecutive stops and keep repeated stop occurrences addressable', () => {
  const rules = ['pickup_only', 'pickup_only', undefined, 'dropoff_only', 'dropoff_only', 'no_service'] as const;
  const stops = sequence('abcbde').map((stop, i) => ({...stop, restriction: rules[i]}));
  const service = gtfsLineService(line, [{id: 0, stops}], 'forward', {...ride, stopCount: 1});
  const timeline = stopTimeline(service.line.stops, 36);
  expect(timeline.headers).toEqual([0, 3, 5, 8]);
  expect(timeline.headers.map(i => timeline.items[i].stopIndex)).toEqual([0, 2, 3, 5]);
  expect(timeline.positions[service.highlight!.board]).toEqual({index: 6, viewOffset: -36});
  expect(timeline.items[6].id).toBe('b:3');
  expect(new Set(timeline.items.map(item => item.id)).size).toBe(timeline.items.length);
});

test('lines without restrictions retain their original indices and no sticky label', () => {
  const {stops} = gtfsLineService(line, directions, 'forward').line;
  const timeline = stopTimeline(stops, 36);
  expect(timeline.headers).toEqual([]);
  expect(timeline.positions[2]).toEqual({index: 2, viewOffset: 0});
});
