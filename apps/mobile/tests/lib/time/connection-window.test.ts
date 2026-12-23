import { getConnectionWindow } from '../../../src/lib/time/connection-window';
import { getJourneyPreview } from '../../../src/services/journey/journey';
import { minute } from '../../../src/lib/time/trip-time';

test('matches the adjacent exact legs; zero, negative, unknown and midnight are not guessed', async () => {
  const {route} = (await getJourneyPreview('home', 'recommended'))!;
  const i = route.legs.findIndex(l => l.kind === 'transfer');
  const conn = getConnectionWindow(route, i)!;
  expect(conn.bufferMinutes).toBe(0);
  const boardTime = Date.UTC(2026, 11, 22, 23, 54);
  const fixture = (buffer: number) => ({ legs: [
    { ...conn.previous, boardTime }, route.legs[i], { ...conn.next, boardTime: boardTime + (conn.previous.minutes + conn.walkMinutes + buffer) * minute },
  ]});
  for (const buffer of [0, 3, -2]) expect(getConnectionWindow(fixture(buffer), 1)?.bufferMinutes).toBe(buffer);
  expect(getConnectionWindow(fixture(NaN), 1)?.bufferMinutes).toBeUndefined();
  expect(getConnectionWindow({legs: [route.legs[i],conn.next]},0)).toBeUndefined();
});
