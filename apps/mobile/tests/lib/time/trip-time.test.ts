import { listPreviewRoutes } from '../../../src/services/planning/planning';
import { getJourneyPreview } from '../../../src/services/journey/journey';
import { addDays, minute, parseTime, sameLocalDay } from '../../../src/lib/time/trip-time';

test('the picker permits exactly seven days ahead and rejects earlier, later and malformed times', () => {
  const now = new Date(2026, 11, 28, 14, 37).getTime();
  const last = addDays(now, 7);
  expect(parseTime(now, '14', '37', now)).toBe(now);
  expect(parseTime(last, '14', '37', now)).toBe(last);
  expect(parseTime(now, '14', '36', now)).toEqual(expect.any(String));
  expect(parseTime(last, '14', '38', now)).toEqual(expect.any(String));
  expect(parseTime(last, '24', '00', now)).toEqual(expect.any(String));
  expect(parseTime(last, '09', '60', now)).toEqual(expect.any(String));
  expect(parseTime(last, '', '00', now)).toEqual(expect.any(String));
});

test('arrive by works backward across midnight for each route and both private rides', async () => {
  const at = new Date(2027, 0, 1, 0, 2).getTime();
  const request = { schedule: { mode: 'arrive' as const, at }, pickupMinutes: 15, dropoff: true };
  const { routes } = await listPreviewRoutes('work', request);
  expect(routes.map((route) => route.departuresAt)).toEqual(['23:03', '23:08', '22:55']);
  for (const route of routes) {
    expect(route.departure + route.minutes * minute).toBe(at);
    expect(route.arrivalAt).toBe('0:02');
  }
  const journey = await getJourneyPreview('work', 'recommended', request);
  expect(journey?.route.departure).toBe(routes[0].departure);
  expect(journey?.scenario.actualArrival).toBe('23:59');
});

test('day selection and overnight labels compare local calendar dates across the year boundary', () => {
  const lastMinute = new Date(2026, 11, 31, 23, 59).getTime();
  expect(sameLocalDay(new Date(2026, 11, 31).getTime(), lastMinute)).toBe(true);
  expect(sameLocalDay(lastMinute, lastMinute + minute)).toBe(false);
});
