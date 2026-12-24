import { exitGuidance, getJourneyPreview, type JourneyFeedStatus } from '../../src/services/journey/journey';
import { colors } from '../../src/theme/index';
import { fitRoute, journeyMap, rideGuidance, rideIcon } from '../../src/features/journey/lib/ride-guidance';

async function sample(pickupMinutes = 0) {
  const trip = await getJourneyPreview('home', 'recommended', {
    pickupMinutes, dropoff: !!pickupMinutes, schedule: { mode: 'depart', at: new Date(2026, 5, 1, 9, 0).getTime() },
  });
  if (!trip) throw new Error('Missing journey');
  const { steps } = trip;
  return (key: string, feed: JourneyFeedStatus = 'simulated', reroute?: string) => {
    const index = steps.findIndex((entry) => entry.id.startsWith(key));
    const step = steps[index];
    return { step, icon: rideIcon(step), ...rideGuidance(steps, index, trip.trip.origin, reroute, feed, 390, 380) };
  };
}

test('walks and transfers show the path to the next boarding point', async () => {
  const guidance = await sample();
  const walk = guidance('walk');
  expect(walk.icon).toBe('walk');
  expect(walk.markers.map((m) => m.guidance?.label)).toEqual(['Start', 'Board here']);
  const feature = walk.route!.sources.itinerary.data.features[0];
  expect(feature.properties).toMatchObject({ kind: 'footpath', dotted: true, outlineWidth: 0 });
  expect(feature.geometry.coordinates.at(-1)).toEqual(walk.step.coordinates);
  expect(guidance('transfer').title).toContain('Rehovot Train Station');
  expect(guidance('transfer').detail).toContain('R1');
  expect(guidance('walk-4').markers.at(-1)?.guidance?.label).toBe('Destination');
});

test('waiting, riding, and getting off focus on the relevant vehicle and stop', async () => {
  const guidance = await sample();
  const wait = guidance('board-bus');
  expect(wait.title).toBe('Wait for Bus 51');
  expect(wait.detail).toContain('9:06');
  expect(wait.markers.map((m) => m.guidance?.label)).toEqual(['Bus 51', 'Board here']);
  const ride = guidance('ride-bus', 'simulated', '66');
  expect(ride.markers[0].guidance?.label).toBe('Bus 66');
  expect(ride.markers[1].name).toContain('Weizmann Institute');
  expect(ride.markers[1].coordinates).toEqual(ride.step.coordinates);

  const rail = guidance('ride-lightRail', 'simulated', '66');
  expect(rail.icon).toBe('lightRail');
  expect(rail.markers[0].guidance?.label).toBe('Light rail R1');
  expect(rail.detail).toContain('Science Park');
});

test('private steps and degraded feeds never show an unrelated vehicle', async () => {
  const guidance = await sample(10);
  expect(guidance('private').icon).toBe('car');
  expect(guidance('private').markers[0].guidance?.label).toBe('Pickup');
  for (const feed of ['scheduled', 'stale', 'live'] as const) {
    expect(guidance('board-bus', feed).markers.map((m) => m.id)).toEqual(['target']);
    expect(guidance('ride-lightRail', feed).markers.map((m) => m.id)).toEqual(['target']);
  }
});

test('Home retains the whole route while focusing a preview without a live vehicle', async () => {
  const { steps, trip } = (await getJourneyPreview('home', 'recommended'))!;
  const bus = steps.findIndex((step) => step.kind === 'bus' && step.action === 'Enjoy the ride');
  expect(bus).toBeGreaterThan(0);
  const map = (current: number, preview?: number) =>
    journeyMap(steps, current, trip.origin, undefined, 'simulated', 390, 380, preview);
  const preview = map(0, bus);
  const segments = preview.route.sources.itinerary.data.features;
  expect(segments.some(({ properties }) => properties.muted && properties.kind === 'lightRail')).toBe(true);
  const active = segments.at(-1)!.properties;
  expect(active).toMatchObject({ muted: false, kind: 'bus', color: colors.bus, width: 8, outlineWidth: 10, dotted: false });
  for (const { properties } of segments.filter(({ properties }) => properties.muted)) {
    expect(properties).toMatchObject({ opacity: 0.75, width: properties.dotted ? 3 : 5, outlineWidth: properties.dotted ? 0 : 7 });
  }
  expect(preview.zoom).toBeGreaterThanOrEqual(map(0).zoom);
  expect(preview.markers.some(({ id }) => id === 'vehicle')).toBe(false);
  expect(map(bus).markers.some(({ id }) => id === 'vehicle')).toBe(true);
});

test.each([['home', 'home'], ['work', 'work'], ['azrieli', 'flag']])(
  'preview and active map mark %s at the same destination', async (id, icon) => {
    const { steps, trip } = (await getJourneyPreview(id, 'recommended'))!;
    const preview = journeyMap(steps, 0, trip.origin, undefined, 'scheduled', 350, 210);
    const active = journeyMap(steps, 0, trip.origin, undefined, 'live', 390, 460);
    expect(preview.route.sources.itinerary.data).toEqual(active.route.sources.itinerary.data);
    const end = preview.markers.find((entry) => entry.id === 'destination');
    expect(end).toMatchObject({ coordinates: steps.at(-1)!.coordinates, guidance: { icon } });
    expect(active.markers).toContainEqual(end);
    expect(preview.markers.some((entry) => entry.id === 'vehicle')).toBe(false);
    const arrival = journeyMap(steps, 0, trip.origin, undefined, 'live', 390, 460, steps.length - 1);
    expect(arrival.markers).toEqual([end]);
  },
);

test.each(['bus', 'lightRail'])('the %s exit cue keeps the same highlighted route', async kind => {
  const { steps, trip } = (await getJourneyPreview('home', 'recommended'))!;
  const index = steps.findIndex(step => step.kind === kind && step.action === 'Enjoy the ride');
  const before = journeyMap(steps, index, trip.origin, undefined, 'live', 390, 380);
  const exiting = steps.map((step, i) => i === index ? exitGuidance(step) : step);
  const after = journeyMap(exiting, index, trip.origin, undefined, 'live', 390, 380);
  expect(after.title).toBe('Check the stop sign');
  expect(after.route).toEqual(before.route);
  expect(after.center).toEqual(before.center);
  expect(after.zoom).toBe(before.zoom);
  expect(after.detail).toContain('Planned alighting');
});

test('single-stop overview and close boarding focus keep their distinct zoom limits', async () => {
  const point: [number, number] = [34.8, 31.9];
  expect(fitRoute([point], 390, 380)).toEqual({ center: point, zoom: 16 });
  expect((await sample())('board-bus', 'scheduled').zoom).toBe(17.5);
});

test('dense line shapes fit the same viewport as their extrema without argument limits', () => {
  const first: [number, number] = [34.89, 31.95];
  const interior: [number, number] = [34.85, 32.01];
  const last: [number, number] = [34.8, 32.08];
  const dense = Array<[number, number]>(200_000).fill(interior);
  dense[0] = first;
  dense[dense.length - 1] = last;
  expect(fitRoute(dense, 390, 380)).toEqual(fitRoute([first, last], 390, 380));
});
