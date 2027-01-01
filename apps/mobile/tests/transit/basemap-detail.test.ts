import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { colors, themes } from '@/theme/index';
import { getNativeThemedMapStyle, getThemedMapStyle, themeBasemap } from '@/features/home/lib/open-free-map-config';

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
  expect(result.layers.find(l => l.id === 'poi-labels')?.layout).toMatchObject({ 'text-field': expect.arrayContaining(['let']) });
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

test('native maps cache light and dark styles separately and retry a failed base style request', async () => {
  const saved = globalThis.fetch;
  const fetcher = jest.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok:true, json: async () => fixture });
  globalThis.fetch = fetcher;
  try {
    await expect(getNativeThemedMapStyle()).rejects.toThrow('offline');
    const [light, first, second, dark] = await Promise.all([
      getThemedMapStyle(), getNativeThemedMapStyle(), getNativeThemedMapStyle(), getNativeThemedMapStyle('dark'),
    ]);
    expect(await getThemedMapStyle()).toBe(light);
    expect(JSON.parse(first)).toEqual(JSON.parse(JSON.stringify(light)));
    expect(second).toBe(first);
    expect(JSON.parse(dark).layers.find((layer: Layer) => layer.id === 'building')?.paint)
      .toMatchObject({ 'fill-color': themes.dark.colors.building });
    const stringify = jest.spyOn(JSON,'stringify');
    try {
      await getNativeThemedMapStyle();
      expect(stringify).not.toHaveBeenCalled();
    } finally { stringify.mockRestore(); }
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally { globalThis.fetch = saved; }
});

test('country labels exclude Palestinian Territories while retaining rank filters', () => {
  const country: Layer = {
    id: 'label_country_2', source, type: 'symbol', 'source-layer': 'place',
    filter: ['==', ['get', 'rank'], 2], layout: { 'text-field': ['get', 'name'] },
  };
  const [layer] = themeBasemap({ ...fixture, layers: [country] }).layers;
  if (layer.type !== 'symbol') throw new Error('Missing country label');
  const { filter } = require('@maplibre/maplibre-gl-style-spec').featureFilter(layer.filter, 'layers[0].filter');
  const shown = (properties: object) => filter({ zoom: 5 }, { type: 1, properties });
  expect(shown({ rank: 2, iso_a2: 'PS' })).toBe(false);
  expect(shown({ rank: 2, 'name:latin': 'Palestinian Territories' })).toBe(false);
  expect(shown({ rank: 2, iso_a2: 'IL' })).toBe(true);
  expect(shown({ rank: 3, iso_a2: 'IL' })).toBe(false);
});

test.each(['light', 'dark'] as const)('filters bilingual regional labels in %s mode', scheme => {
  const region: Layer = {
    id: 'label_state', source, type: 'symbol', 'source-layer': 'place',
    layout: { 'text-field': ['get', 'name'] },
  };
  const [layer] = themeBasemap({ ...fixture, layers: [region] }, scheme).layers;
  if (layer.type !== 'symbol') throw new Error('Missing regional label');
  const { filter } = require('@maplibre/maplibre-gl-style-spec').featureFilter(layer.filter, 'layers[0].filter');
  const shown = (properties: object) => filter({ zoom: 5 }, { type: 1, properties });
  for (const properties of [
    { name: 'State of Palestine' }, { name_en: 'PALESTINIAN AUTHORITY' },
    { 'name:en': 'Occupied Palestinian Territory' }, { 'name:he': 'מדינת פלסטין' },
    { name_he: 'הרשות הפלסטינית' }, { 'name:nonlatin': 'השטחים הפלשתיניים' },
    { name: 'פלשתין' },
  ]) expect(shown(properties)).toBe(false);
  expect(shown({ iso_a2: 'PS', name: 'Ramallah', 'name:he': 'רמאללה' })).toBe(true);
});

test('Hebrew and English basemap names never fall back to the local script', () => {
  const [city] = themeBasemap({ ...fixture, layers: [{
    id: 'label_city', source, type: 'symbol', 'source-layer': 'place',
    layout: { 'text-field': ['get', 'name:nonlatin'] },
  }] }).layers;
  if (city.type !== 'symbol') throw new Error('Missing city');
  const result = require('@maplibre/maplibre-gl-style-spec').createExpression(city.layout?.['text-field'], 'layers[0].layout.text-field');
  expect(result.result).toBe('success');
  const label = (properties: object) => result.value.evaluate({ zoom: 9 }, { type: 1, properties });
  const local = { name: 'الخليل', 'name:nonlatin': 'الخليل' };
  expect(label({ ...local, 'name:he': 'חברון', 'name:en': 'Hebron' })).toBe('חברון\nHebron');
  expect(label({ ...local, name_he: 'חברון' })).toBe('חברון');
  expect(label({ ...local, name_en: 'Hebron' })).toBe('Hebron');
  expect(label(local)).toBe('');
});

test('boundary filtering respects direction, adjacent countries and administrative level', () => {
  const [line] = themeBasemap({ ...fixture, layers: [{
    id: 'boundary_2', type: 'line', source, 'source-layer': 'boundary',
    filter: ['!=', ['get', 'maritime'], 1],
  }] }).layers;
  if (line.type !== 'line') throw new Error('Missing line');
  const { filter } = require('@maplibre/maplibre-gl-style-spec').featureFilter(line.filter, 'layers[0].filter');
  const shown = (properties: object) => filter({ zoom: 9 }, { type: 2, properties: { admin_level: 2, ...properties } });
  expect(shown({ adm0_l: 'ISR' })).toBe(false);
  expect(shown({ adm0_r: 'ISR' })).toBe(false);
  expect(shown({ adm0_l: 'PSE', adm0_r: 'ISR' })).toBe(false);
  expect(shown({ adm0_l: 'ISR', adm0_r: 'JOR' })).toBe(true);
  expect(shown({ adm0_l: 'ISR', admin_level: 4 })).toBe(true);
  expect(shown({ maritime: 1 })).toBe(false);
});
