import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { colors } from '@/theme/index';
import { getNativeThemedMapStyle, getThemedMapStyle, openFreeMapStyle, themeBasemap } from '@/features/home/lib/open-free-map-config';

type Layer = StyleSpecification['layers'][number];
const source = 'openmaptiles';
const road = (id: string, minzoom?: number): Layer => ({ type: 'line', id, source, 'source-layer': 'transportation', minzoom });
const fixture: StyleSpecification = {
  version: 8,
  sources: { [source]: { type: 'vector', tiles: ['https://example.com/{z}/{x}/{y}.pbf'], attribution: 'Map contributors' } },
  layers: [
    { id: 'building', type: 'fill', source, 'source-layer': 'building', minzoom: 12 },
    road('highway_minor', 8), road('highway_path'), road('highway_motorway_inner', 6), road('railway', 13),
    { id: 'aeroway-area', type: 'fill', source, 'source-layer': 'aeroway', minzoom: 4 },
    { id: 'poi-icons', type: 'symbol', source, 'source-layer': 'poi', layout: { 'icon-image': 'star' } },
    { id: 'poi-labels', type: 'symbol', source, 'source-layer': 'poi', layout: { 'icon-image': 'star', 'text-field': ['get', 'name:he'] } },
    { id: 'station', type: 'symbol', source, 'source-layer': 'poi', layout: { 'icon-image': 'rail' } },
    { id: 'water_name_point_label', type: 'symbol', source, 'source-layer': 'water_name', layout: { 'text-field': ['get', 'name'] } },
  ],
};
const count = (style: StyleSpecification, z: number) => style.layers.filter(l => (l.minzoom ?? 0) <= z && z < (l.maxzoom ?? 25)).length;

test('Home basemap defers local detail but preserves rail, major roads, attribution, label order and source inputs', () => {
  const text = JSON.stringify(fixture);
  const result = themeBasemap(fixture);
  expect(JSON.stringify(fixture)).toBe(text);
  expect(result.sources).toBe(fixture.sources);
  expect(result.layers.map(l => l.id)).toEqual(fixture.layers.filter(l => l.id !== 'poi-icons').map(l => l.id));
  expect(result.layers.map(l => [l.id, l.minzoom]).slice(0,6)).toEqual([
    ['building',14], ['highway_minor',11], ['highway_path',13],
    ['highway_motorway_inner',6], ['railway',13], ['aeroway-area',13],
  ]);
  expect(result.layers.find(l => l.id === 'building')?.paint).toMatchObject({ 'fill-color': colors.building });
  expect(result.layers.find(l => l.id === 'poi-labels')?.layout).toMatchObject({ 'text-field': ['get','name:he'] });
  expect(result.layers.find(l => l.id === 'station')?.paint).not.toHaveProperty('icon-opacity');
  expect(result.layers.find(l => l.id === 'water_name_point_label')?.paint).not.toHaveProperty('icon-opacity');
  // Number of zoom-eligible style layers in this small representative fixture, not a GPU benchmark.
  expect([8,12,15].map(z => [count(fixture,z),count(result,z)])).toEqual([[8,4],[9,5],[10,9]]);
});

test('tighter upstream limits and similarly named layers from other sources are retained', () => {
  const optimized = themeBasemap({ ...fixture, layers: [
    road('highway_minor',16), { ...road('highway_path'), maxzoom: 10 },
    { type: 'fill', id: 'building', 'source-layer': 'building', source: 'custom' },
  ] });
  expect(optimized.layers.map(l => l.minzoom)).toEqual([16, undefined, undefined]);
});

test('native maps share the themed web style and serialize once, while a failed first load retries', async () => {
  const saved = globalThis.fetch;
  const fetcher = jest.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok:true, json: async () => fixture });
  globalThis.fetch = fetcher;
  try {
    expect(await getNativeThemedMapStyle()).toBe(openFreeMapStyle);
    const [web, first, second] = await Promise.all([getThemedMapStyle(), getNativeThemedMapStyle(), getNativeThemedMapStyle()]);
    expect(await getThemedMapStyle()).toBe(web);
    expect(JSON.parse(first)).toEqual(JSON.parse(JSON.stringify(web)));
    expect(second).toBe(first);
    const stringify = jest.spyOn(JSON,'stringify');
    try {
      await getNativeThemedMapStyle();
      expect(stringify).not.toHaveBeenCalledWith(web);
    } finally { stringify.mockRestore(); }
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally { globalThis.fetch = saved; }
});
