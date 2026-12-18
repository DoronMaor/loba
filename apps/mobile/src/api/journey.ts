import type { Trip } from './index';
import { getPreviewRoute, type PreviewRoute, type RouteRequest } from './planning';

export type JourneyActionState =
  | 'Chill walk'
  | 'Walk faster'
  | 'Wait here'
  | 'Enjoy the ride'
  | 'Get off next'
  | 'Arrived';

export type JourneyFeedStatus = 'live' | 'stale' | 'scheduled';

export interface JourneyStep {
  id: string;
  action: JourneyActionState;
  title: string;
  detail: string;
  stopName: string;
  line?: string;
  kind: 'walk' | 'private' | 'bus' | 'rail' | 'transfer' | 'arrived';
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
  'Current location': [34.8113, 31.8928],
  'Herzl / Menucha VeNachala': [34.8113, 31.8948],
  'Weizmann Institute': [34.8105, 31.9075],
  'Rehovot Train Station': [34.8072, 31.9086],
  'Science Park': [34.8095, 31.9125],
  'Rehovot Mall': [34.8085, 31.8915],
  'Bilu Junction': [34.8185, 31.8695],
};

function coordsFor(name: string): [number, number] {
  return rehovotStopCoords[name] ?? [34.8113, 31.8928];
}

const disruptions: JourneyDisruption[] = [
  { title: 'Still on track', detail: 'Bus delayed by 2 min near Herzl St.', action: 'Your connection at Weizmann Institute is safe.', time: '10:19', color: '#72df95' },
  { title: 'We’ve adjusted', detail: 'Tight transfer at Weizmann Institute', action: 'Board line 66 instead for a faster arrival.', rerouteLine: '66', time: '10:23', color: '#e8bd6a' },
  { title: 'Change of plans', detail: 'Service slowed on Herzl St.', action: 'Get off at Rehovot Mall and walk 3 min.', time: '10:31', color: '#f39280' },
];

export function buildJourneySteps(route: PreviewRoute, trip: Trip): JourneyStep[] {
  const steps: JourneyStep[] = [];
  route.legs.forEach((leg, index) => {
    if (leg.kind === 'private') {
      const minutes = Number(leg.label.match(/(\d+)\s*min/)?.[1] ?? 5);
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
      const minutes = Number(leg.label.match(/(\d+)\s*min/)?.[1] ?? route.walkMinutes);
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
      const minutes = Number(leg.label.match(/(\d+)\s*min/)?.[1] ?? 3);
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
      minutes: 2,
      coordinates: coordsFor(leg.from),
    });
    steps.push({
      id: `ride-${leg.kind}-${index}`,
      action: 'Enjoy the ride',
      title: `Ride ${leg.line} · ${leg.stops} stops`,
      detail: `Until ${leg.to} · ${leg.minutes} min`,
      stopName: leg.to,
      line: leg.line,
      kind: leg.kind,
      minutes: leg.minutes,
      coordinates: coordsFor(leg.to),
    });
    steps.push({
      id: `alight-${leg.kind}-${index}`,
      action: 'Get off next',
      title: `Get off at ${leg.to}`,
      detail: `Scheduled arrival ${leg.alightAt}`,
      stopName: leg.to,
      line: leg.line,
      kind: leg.kind,
      minutes: 1,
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

export async function getJourneyPreview(destinationId = 'azrieli', routeId = 'recommended', request: RouteRequest = { pickupMinutes: 0, dropoff: false }) {
  const preview = await getPreviewRoute(destinationId, routeId, request);
  if (!preview) return undefined;
  const { route } = preview;
  const legs = route.legs.filter((leg) => 'line' in leg);
  const stops = [...new Set([...legs.flatMap((leg) => [leg.from, leg.to]), preview.trip.destination.name])];
  const [hours, minutes] = route.arrivalAt.split(':').map(Number);
  const savedMinutes = 3;
  const actual = hours * 60 + minutes - savedMinutes;
  const actualArrival = Math.floor(actual / 60) + ':' + String(actual % 60).padStart(2, '0');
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
      journeyTime: route.minutes,
      arrivalSummary: savedMinutes + ' minutes earlier than planned',
      disruptions,
    },
  };
}
