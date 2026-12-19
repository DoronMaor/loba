import { layoutMarkers } from '../src/features/home/marker-layout';
import type { MapStop } from '../src/features/home/open-free-map-config';
import { colors } from '../src/theme';

function marker(id: string, longitude: number): MapStop {
  return {
    id, name: id, coordinates: [longitude, 32],
    guidance: { icon: id === 'vehicle' ? 'bus' : id === 'destination' ? 'flag' : 'pin', color: colors.bus, label: 'Bus 66' },
  };
}

test('the action stays visible when the whole trip fits under one icon', () => {
  const stops = [marker('vehicle', 34.8), marker('target', 34.801)];
  const overview = layoutMarkers(stops, 12);
  expect(overview).toHaveLength(2);
  expect(overview[0].diameter).toBe(30);
  const detail = layoutMarkers(stops, 17);
  expect(detail).toHaveLength(2);
  expect(detail.find(({ stop }) => stop.id === 'vehicle')?.line).toBe('66');
  expect(detail[0].diameter).toBe(36);
});

test('close markers leave route visible and omit the wide line label', () => {
  const stops = [marker('target', 34.8), marker('vehicle', 34.8004)];
  const markers = layoutMarkers(stops, 16);
  expect(markers).toHaveLength(2);
  expect(markers.every(({ diameter, line }) => diameter === 30 && !line)).toBe(true);
});

test('ordinary interactive bus stops are never hidden by guidance layout', () => {
  const stop = { id: 'stop', name: 'Stop', coordinates: [34.8, 32] } satisfies MapStop;
  expect(layoutMarkers([stop, marker('target', 34.8)], 9).map(m => m.stop)).toContain(stop);
});

test('moderate zoom-out keeps markers readable without widening the vehicle badge', () => {
  const stops = [marker('target', 34.8), marker('vehicle', 34.82)];
  for (const zoom of [12, 13, 14]) {
    const markers = layoutMarkers(stops, zoom);
    expect(markers).toHaveLength(2);
    expect(markers.every(m => m.diameter >= 33 && m.iconSize >= 21 && !m.line)).toBe(true);
  }
});

test('overlapping icons stay at their exact coordinates with the next action on top', () => {
  const stops = ['target', 'destination', 'vehicle'].map(id => marker(id, 34.8));
  for (const zoom of [8, 10, 12, 14]) {
    const markers = layoutMarkers(stops, zoom);
    expect(markers.map(m => m.stop.id)).toEqual(['vehicle', 'destination', 'target']);
    for (const marker of markers) {
      expect(marker.stop.coordinates).toEqual([34.8, 32]);
      expect(marker).not.toHaveProperty('offset');
    }
  }
});
