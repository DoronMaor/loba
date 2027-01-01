import { lineLabels, placeLabel } from '@/services/transit/passenger-label';
import { gtfsLineService } from '@/services/transit/line-service';

const line = {
  id:'r', shortName:'7א', longName:'א-ב<->ג-ד-2#', mode:'bus' as const, agencyId:'a', routeType:3,
};

test('old recents hide MOT suffixes while preserving ordinary hyphens and route numbers', () => {
  expect(lineLabels(line)).toMatchObject({origin:'א-ב', destination:'ג-ד'});
  expect(lineLabels({...line, longName:'Platform-2'}).title).toBe('Platform-2');
  expect(lineLabels({...line, longName:''}).title).toBe('7א');
  expect(placeLabel('מרכז_עיר  א', 'עיר א')).toBe('מרכז עיר א');
});

test('the representative headsign only applies in its own direction', () => {
  const metadata = {...line, directionId:0, destinationName:'Central', destinationCity:'Town'};
  const stops = ['First','Last'].map(name => ({name, id:name, lat:32, lon:35}));
  const directions = [{id:0, stops}, {id:1, stops:[...stops].reverse()}];
  expect(gtfsLineService(metadata, directions, 'forward').line.to).toBe('Central, Town');
  expect(gtfsLineService(metadata, directions, 'reverse').line.to).toBe('First');
});
