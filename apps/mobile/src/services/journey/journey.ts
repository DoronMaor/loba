import { rehovotStopCoords } from '../demo/mock-stop-coordinates';
import { type TransportMode } from '@/services/transit/transport-mode';
import { colors } from '@/theme/index';
import { isTransitLeg } from '../../lib/time/connection-window';
import { clock, minute } from '../../lib/time/trip-time';
import { getPreviewRoute, type PreviewRoute, type RouteRequest } from '../planning/planning';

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
  routeLegIndex?: number;
  /** Geographic reference for a public stop, never device/pickup coordinates. */
  publicStopPoint?: [number, number];
  action: JourneyActionState;
  title: string;
  detail: string;
  stopName: string;
  line?: string;
  headsign?: string;
  stops?: number;
  boardAt?: string;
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

export function coordsFor(name: string): [number, number] {
  return rehovotStopCoords[name] ?? [34.8113, 31.8928];
}

const disruptions: JourneyDisruption[] = [
  { title: 'Still on track', detail: 'Bus delayed by 2 min near Herzl St.', action: 'Check the times at Weizmann Institute before changing.', time: '10:19', color: colors.accentBright },
  { title: 'We’ve adjusted', detail: 'Tight transfer at Weizmann Institute', action: 'Review line 66 on the map and confirm its sign before boarding.', rerouteLine: '66', time: '10:23', color: colors.warningBright },
  { title: 'Change of plans', detail: 'Service slowed on Herzl St.', action: 'Check the sign for Rehovot Mall before getting off.', time: '10:31', color: colors.dangerBright },
];

export function buildJourneySteps(route: PreviewRoute, trip: { origin: string; destination: { name: string } }): JourneyStep[] {
  const steps: JourneyStep[] = [];
  route.legs.forEach((leg, index) => {
    const onward = route.legs[index + 1];
    if (leg.kind === 'private') {
      const minutes = leg.duration;
      steps.push({
        routeLegIndex: index,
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
      const stopName = isTransitLeg(onward) ? onward.from : trip.destination.name;
      steps.push({
        routeLegIndex: index, publicStopPoint: isTransitLeg(onward) ? rehovotStopCoords[stopName] : undefined,
        id: `walk-${index}`,
        action: 'Chill walk',
        title: isFinal ? `Walk to ${trip.destination.name}` : 'Walk to boarding stop',
        detail: leg.label,
        stopName,
        kind: 'walk',
        minutes,
        coordinates: coordsFor(stopName),
      });
      return;
    }
    if (leg.kind === 'transfer') {
      const minutes = leg.duration;
      steps.push({
        routeLegIndex: index, publicStopPoint: isTransitLeg(onward) ? rehovotStopCoords[onward.from] : undefined,
        id: `transfer-${index}`,
        action: 'Walk faster',
        title: 'Transfer to platform',
        detail: leg.label,
        stopName: isTransitLeg(onward) ? onward.from : '',
        kind: 'transfer',
        minutes,
        coordinates: coordsFor(isTransitLeg(onward) ? onward.from : ''),
      });
      return;
    }
    if (!('line' in leg)) return;
    steps.push({
      routeLegIndex: index, publicStopPoint: rehovotStopCoords[leg.from],
      id: `board-${leg.kind}-${index}`,
      action: 'Wait here',
      title: `Board ${leg.line} at ${leg.from}`,
      detail: `Departs at ${leg.boardAt}`,
      stopName: leg.from,
      line: leg.line,
      headsign: leg.headsign,
      boardAt: leg.boardAt,
      kind: leg.kind,
      minutes: steps.some(step => step.line) ? 0 : Math.max(0, route.nextBusMinutes - route.pickupMinutes - route.walkMinutes),
      coordinates: coordsFor(leg.from),
    });
    steps.push({
      routeLegIndex: index, publicStopPoint: rehovotStopCoords[leg.to],
      id: `ride-${leg.kind}-${index}`,
      action: 'Enjoy the ride',
      title: `Ride ${leg.line} to ${leg.to}`,
      detail: `${leg.stops === undefined ? '' : leg.stops + (leg.stops === 1 ? ' stop · ' : ' stops · ')}${leg.minutes} min · Scheduled arrival ${leg.alightAt}`,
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
    alightAt: route.arrivalAt,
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
    detail: step.alightAt ? `Planned alighting · ${step.alightAt}` : 'Check the stop sign before getting off.',
    minutes: Math.ceil(step.minutes / Math.max(1, step.stops ?? 1)),
  };
}

/** Index one immutable itinerary; an exit cue overrides only its current leg. */
export function createRideCountdown(route: PreviewRoute, steps: readonly JourneyStep[]) {
  const suffix = new Array<number>(steps.length + 1);
  suffix[steps.length] = 0;
  for (let i = steps.length - 1; i >= 0; i--) suffix[i] = steps[i].minutes + suffix[i + 1];
  return (index: number, cueMinutes?: number) => {
    const remaining = cueMinutes === undefined ? (suffix[index] ?? 0) : cueMinutes + (suffix[index + 1] ?? 0);
    // A tight departure can overlap the initial walk in the sample schedule.
    return Math.min(route.minutes - (index > 0 ? route.pickupMinutes : 0), remaining);
  };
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
