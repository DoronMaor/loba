import { transitApi } from '@/services/transit/transit';
import { markerStyles } from '@/features/home/lib/marker-styles';
import { mapStopLabel, openFreeMapCenter, openFreeMapZoom } from '@/features/home/lib/open-free-map-config';

test('default Home sample map shows space between the bus, train and light-rail signs', () => {
  const map = markerStyles(transitApi.getHomeStations());
  const center = openFreeMapCenter;
  const scale = 512 * 2 ** openFreeMapZoom / 360;
  const positions = map.flatMap(({ stop }) => {
    const x = (stop.coordinates[0] - center[0]) * scale;
    const y = (stop.coordinates[1] - center[1]) * scale / Math.cos(center[1] * Math.PI / 180);
    // Centered 320x480 viewport with at least 22px reserved for the marker hit target.
    return Math.abs(x) < 138 && Math.abs(y) < 218 ? [{ stop, x, y }] : [];
  });
  expect(new Set(positions.map(({ stop }) => stop.stationMode))).toEqual(new Set(['bus', 'train', 'lightRail']));
  for (const { stop, x, y } of positions.filter(({ stop }) => stop.stationMode !== 'bus')) {
    expect(positions.filter(other => other.stop.id !== stop.id)
      .every(other => Math.hypot(other.x - x, other.y - y) >= 44)).toBe(true);
    expect(mapStopLabel(stop)).toContain('Sample');
    expect(transitApi.getStationPreview(stop.id)).toMatchObject({ mode: stop.stationMode, departures: [] });
  }
  expect(transitApi.search('stations', 'Sample train station')).toEqual([]);
  expect(transitApi.search('stations', 'Sample light rail station')).toEqual([]);
});
