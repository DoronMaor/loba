import { getPreviewRoute, type RouteRequest } from './planning';

const disruptions = [
  { title: 'Still on track', detail: 'Bus delayed by 4 min', action: 'Your connection is safe.', time: '10:19', color: '#72df95' },
  { title: "We’ve adjusted", detail: 'Connection missed', action: 'Take line 66 instead.', rerouteLine: '66', time: '10:23', color: '#e8bd6a' },
  { title: 'Change of plans', detail: 'Service interrupted', action: 'Get off at Geha Junction.', time: '10:31', color: '#f39280' },
];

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
  return {
    trip: { ...preview.trip, line: route.line, minutes: route.minutes, stops },
    scenario: {
      arrival: route.arrivalAt,
      actualArrival,
      minutesRemaining: 8,
      nextStop: legs[0]?.to ?? preview.trip.destination.name,
      stops,
      journeyTime: route.minutes,
      arrivalSummary: savedMinutes + ' minutes earlier than planned',
      disruptions,
    },
  };
}
