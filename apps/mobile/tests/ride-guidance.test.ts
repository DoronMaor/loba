import { getJourneyPreview, type JourneyFeedStatus } from '../src/api/journey';
import { rideGuidance, rideIcon } from '../src/features/journey/ride-guidance';

async function sample(pickupMinutes = 0) {
  const trip = await getJourneyPreview('home', 'recommended', {
    pickupMinutes, dropoff: !!pickupMinutes, schedule: { mode: 'depart', at: new Date(2026, 5, 1, 9, 0).getTime() },
  });
  if (!trip) throw new Error('Missing journey');
  const { steps } = trip;
  return (key: string, feed: JourneyFeedStatus = 'live', reroute?: string) => {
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
  expect(feature.properties.kind).toBe('footpath');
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
  const ride = guidance('ride-bus', 'live', '66');
  expect(ride.markers[0].guidance?.label).toBe('Bus 66');
  expect(ride.markers[1].name).toContain('Weizmann Institute');
  expect(ride.markers[1].coordinates).toEqual(ride.step.coordinates);
  expect(guidance('alight-bus').title).toBe('Get off next');
  const rail = guidance('ride-rail', 'live', '66');
  expect(rail.icon).toBe('rail');
  expect(rail.markers[0].guidance?.label).toBe('Rail R1');
  expect(rail.detail).toContain('Science Park');
});

test('private steps and degraded feeds never show an unrelated vehicle', async () => {
  const guidance = await sample(10);
  expect(guidance('private').icon).toBe('car');
  expect(guidance('private').markers[0].guidance?.label).toBe('Pickup');
  for (const feed of ['scheduled', 'stale'] as const) {
    expect(guidance('board-bus', feed).markers.map((m) => m.id)).toEqual(['target']);
    expect(guidance('ride-rail', feed).markers.map((m) => m.id)).toEqual(['target']);
  }
});
