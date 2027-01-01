import { loadTestCatalog } from '../helpers/transit-catalog';
import { createCatalogIndex } from '../../src/services/transit/catalog-index';
import { transitApi, getTransitServiceDay, stationTimetable } from '../../src/services/transit/transit';

beforeAll(loadTestCatalog);

test('normalized terms preserve ordering and stable records across search and recents', () => {
  const records = [{id:'b', name:'Light Rail רכבת קלה'}, {id:'a', name:'BLUE רכבת Light Rail'}];
  const fields = jest.fn((r:typeof records[number]) => [r.name]);
  const index = createCatalogIndex(records, fields);
  expect(index.byId.get('b')).toBe(records[0]);
  expect(Array.from(index.byId.values())).toEqual(records);
  expect(index.search('   ')).toEqual([]);
  expect(fields).not.toHaveBeenCalled();
  expect(index.search('  LIGHT   רכבת ')).toEqual(records);
  expect(index.search('קלה')[0]).toBe(index.byId.get('b'));
  expect(index.search(' ')).toEqual([]);
  expect(fields).toHaveBeenCalledTimes(records.length);
  const rail = transitApi.search('lines', 'רכבת קלה')[0];
  transitApi.rememberSearch('lines', rail.id);
  expect(transitApi.getRecentSearches('lines')[0]).toBe(rail);
  expect(transitApi.search('lines', 'LIGHT RAIL')[0]).toBe(rail);
});

test('Jerusalem service day rolls over locally; future trips do not inherit live status', () => {
  expect(getTransitServiceDay(new Date('2026-07-01T20:59:59Z'))).toBe('2026-07-01');
  expect(getTransitServiceDay(new Date('2026-07-01T21:00:00Z'))).toBe('2026-07-02');
  const snapshot = transitApi.getStation('central');
  expect(stationTimetable(snapshot,'2026-07-02','2026-07-01')).toEqual([]);
  const next = stationTimetable(snapshot,'2026-07-02','2026-07-03','51');
  expect(next.length).toBeGreaterThan(0);
  expect(next.every(item => item.status === 'Scheduled' && item.line === '51')).toBe(true);
});
