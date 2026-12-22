import { type TransportMode } from '@/api/transport-mode';
import { colors } from '@/theme';
import { clock, minute } from './trip-time';
import { getPreviewRoute, type PreviewRoute, type RouteRequest } from './planning';

export type JourneyActionState =
  | 'Chill walk'
  | 'Walk faster'
  | 'Wait here'
  | 'Enjoy the ride'
  | 'Get off next'
  | 'Arrived';

export type JourneyFeedStatus = 'simulated' | 'live' | 'stale' | 'scheduled';

export interface JourneyStep {
  id: string;
  action: JourneyActionState;
  title: string;
  detail: string;
  stopName: string;
  line?: string;
  stops?: number;
  alightAt?: string;
  kind: 'walk' | 'private' | TransportMode | 'transfer' | 'arrived';
  minutes: number;
  coordinates: [number, number];
}

export interface JourneyDisruption {
  title: string;
  detail: string;
  action: string;
  rerouteLine?: string;
  time: string;
  color: string;
}

const rehovotStopCoords: Record<string, [number, number]> = {
  'Kiryat Moshe': [34.7942, 31.8888],
  'Central Market': [34.8084, 31.8926],
  'Herzl / Binyamin': [34.8112, 31.8963],
  'Municipal Library': [34.8107, 31.8984],
  'City Hall': [34.8118, 31.9001],
  'Herzl / Weizmann': [34.8107, 31.9021],
  'Faculty of Agriculture': [34.8085, 31.9047],
  'North Gate': [34.8116, 31.9101],
  'North Campus': [34.8078, 31.9106],
  'Mada Street': [34.8081, 31.9114],
  'Industrial Park': [34.8041, 31.9043],
  'Bilu Street': [34.8051, 31.8957],
  'South Terminal': [34.8097, 31.8842],
  'Rehovot Center': [34.8113, 31.8935],
  'East Terminal': [34.8188, 31.9138],
  'Home': [34.8135, 31.8918],
  'Work': [34.8108, 31.914],
  'Lev HaMoshava': [34.8142, 31.895],
  'Herzl St.': [34.8113, 31.8935],
  'Mada St. 10': [34.8081, 31.9114],
  'Current location': [34.8113, 31.8928],
  'Herzl / Menucha VeNachala': [34.8113, 31.8948],
  'Weizmann Institute': [34.8105, 31.9075],
  'Rehovot Train Station': [34.8072, 31.9086],
  'Science Park': [34.8095, 31.9125],
  'Rehovot Mall': [34.8085, 31.8915],
  'Bilu Junction': [34.8185, 31.8695],
};

export function coordsFor(name: string): [number, number] {
  return rehovotStopCoords[name] ?? [34.8113, 31.8928];
}

const disruptions: JourneyDisruption[] = [
  { title: 'Still on track', detail: 'Bus delayed by 2 min near Herzl St.', action: 'Your connection at Weizmann Institute is safe.', time: '10:19', color: colors.accentBright },
  { title: 'We’ve adjusted', detail: 'Tight transfer at Weizmann Institute', action: 'Board line 66 instead for a faster arrival.', rerouteLine: '66', time: '10:23', color: colors.warningBright },
  { title: 'Change of plans', detail: 'Service slowed on Herzl St.', action: 'Get off at Rehovot Mall and walk 3 min.', time: '10:31', color: colors.dangerBright },
];

export function buildJourneySteps(route: PreviewRoute, trip: { origin: string; destination: { name: string } }): JourneyStep[] {
  const steps: JourneyStep[] = [];
  route.legs.forEach((leg, index) => {
    if (leg.kind === 'private') {
      const minutes = leg.duration;
      steps.push({
        id: `private-${index}`,
        action: 'Wait here',
        title: leg.label.includes('to transit') ? 'Pickup ride to stop' : 'Drop-off ride to destination',
        detail: leg.label,
        stopName: leg.label.includes('to transit') ? trip.origin : trip.destination.name,
        kind: 'private',
        minutes,
        coordinates: coordsFor(leg.label.includes('to transit') ? trip.origin : trip.destination.name),
      });
      return;
    }
    if (leg.kind === 'walk') {
      const minutes = leg.duration;
      const isFinal = index === route.legs.length - 1;
      steps.push({
        id: `walk-${index}`,
        action: 'Chill walk',
        title: isFinal ? `Walk to ${trip.destination.name}` : 'Walk to boarding stop',
        detail: leg.label,
        stopName: isFinal ? trip.destination.name : 'Herzl / Menucha VeNachala',
        kind: 'walk',
        minutes,
        coordinates: coordsFor(isFinal ? trip.destination.name : 'Herzl / Menucha VeNachala'),
      });
      return;
    }
    if (leg.kind === 'transfer') {
      const minutes = leg.duration;
      steps.push({
        id: `transfer-${index}`,
        action: 'Walk faster',
        title: 'Transfer to platform',
        detail: leg.label,
        stopName: 'Rehovot Train Station',
        kind: 'transfer',
        minutes,
        coordinates: coordsFor('Rehovot Train Station'),
      });
      return;
    }
    if (!('line' in leg)) return;
    steps.push({
      id: `board-${leg.kind}-${index}`,
      action: 'Wait here',
      title: `Board ${leg.line} at ${leg.from}`,
      detail: `Departs at ${leg.boardAt}`,
      stopName: leg.from,
      line: leg.line,
      kind: leg.kind,
      minutes: leg.kind === 'bus' ? Math.max(0, route.nextBusMinutes - route.pickupMinutes - route.walkMinutes) : 0,
      coordinates: coordsFor(leg.from),
    });
    steps.push({
      id: `ride-${leg.kind}-${index}`,
      action: 'Enjoy the ride',
      title: `Ride ${leg.line} to ${leg.to}`,
      detail: `${leg.stops} ${leg.stops === 1 ? 'stop' : 'stops'} · ${leg.minutes} min · Scheduled arrival ${leg.alightAt}`,
      stopName: leg.to,
      line: leg.line,
      stops: leg.stops,
      alightAt: leg.alightAt,
      kind: leg.kind,
      minutes: leg.minutes,
      coordinates: coordsFor(leg.to),
    });
  });
  steps.push({
    id: 'arrival',
    action: 'Arrived',
    title: `Arrive at ${trip.destination.name}`,
    detail: `Planned arrival ${route.arrivalAt}`,
    stopName: trip.destination.name,
    kind: 'arrived',
    minutes: 0,
    coordinates: coordsFor(trip.destination.name),
  });
  return steps;
}

// Keep the itinerary immutable while the sample vehicle approaches its exit.
export function exitGuidance(step: JourneyStep): JourneyStep {
  if (step.action !== 'Enjoy the ride') return step;
  return {
    ...step,
    action: 'Get off next',
    detail: `1 stop remaining · Scheduled arrival ${step.alightAt}`,
    minutes: Math.ceil(step.minutes / Math.max(1, step.stops ?? 1)),
  };
}

export function remainingRideMinutes(route: PreviewRoute, steps: JourneyStep[], index: number) {
  const remaining = steps.slice(index).reduce((total, step) => total + step.minutes, 0);
  // A tight departure can overlap the initial walk in the sample schedule.
  const limit = route.minutes - (index > 0 ? route.pickupMinutes : 0);
  return Math.min(limit, remaining);
}

export function rideStepTitle(step: JourneyStep, busLine?: string) {
  return step.kind === 'bus' && step.line && busLine
    ? step.title.replace(step.line, busLine)
    : step.title;
}

export async function getJourneyPreview(destinationId = 'azrieli', routeId = 'recommended', request: RouteRequest = { pickupMinutes: 0, dropoff: false }) {
  const preview = await getPreviewRoute(destinationId, routeId, request);
  if (!preview) return undefined;
  const { route } = preview;
  const legs = route.legs.filter((leg) => 'line' in leg);
  const stops = [...new Set([...legs.flatMap((leg) => [leg.from, leg.to]), preview.trip.destination.name])];
  const savedMinutes = 3;
  const actualArrival = clock(route.arrival - savedMinutes * minute);
  const trip = { ...preview.trip, line: route.line, minutes: route.minutes, stops };
  const steps = buildJourneySteps(route, trip);

  return {
    trip,
    route,
    steps,
    scenario: {
      arrival: route.arrivalAt,
      actualArrival,
      minutesRemaining: route.minutes,
      nextStop: legs[0]?.to ?? preview.trip.destination.name,
      stops,
      journeyTime: route.minutes - savedMinutes,
      arrivalSummary: savedMinutes + ' minutes earlier than planned',
      disruptions,
    },
  };
}
