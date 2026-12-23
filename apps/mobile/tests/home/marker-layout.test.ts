import { markerStyles } from '../../src/features/home/lib/marker-styles';
import type { MapStop } from '../../src/features/home/lib/open-free-map-config';
import { colors } from '../../src/theme/index';

function marker(id: string, longitude: number): MapStop {
  return {
    id, name: id, coordinates: [longitude, 32],
    guidance: { icon: id === 'vehicle' ? 'bus' : id === 'destination' ? 'flag' : 'pin', color: colors.bus, label: 'Bus 66' },
  };
}

test('nearby badges stay readable and keep the vehicle label for MapLibre placement', () => {
  const badges = markerStyles([marker('vehicle', 34.8), marker('target', 34.8004)]);
  expect(badges[0].line).toBe('66');
  expect(badges.every(b => b.diameter === 34)).toBe(true);
});

test('ordinary interactive bus stops are never hidden by guidance layout', () => {
  const stop = { id: 'stop', name: 'Stop', coordinates: [34.8, 32] } satisfies MapStop;
  expect(markerStyles([stop, marker('target', 34.8)]).map(m => m.stop)).toContain(stop);
});

test('overlapping icons stay at their exact coordinates with the next action on top', () => {
  const stops = ['target', 'destination', 'vehicle'].map(id => marker(id, 34.8));
  {
    const markers = markerStyles(stops);
    expect(markers.map(m => m.stop.id)).toEqual(['vehicle', 'destination', 'target']);
    for (const marker of markers) {
      expect(marker.stop.coordinates).toEqual([34.8, 32]);
      expect(marker).not.toHaveProperty('offset');
    }
  }
});
