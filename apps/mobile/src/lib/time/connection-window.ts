import type { PreviewRoute, RouteLeg } from '../../services/planning/planning';
import { minute } from './trip-time';

export type TransitLeg = Extract<RouteLeg, { line: string }>;
export const isTransitLeg = (leg?: RouteLeg): leg is TransitLeg => !!leg && 'line' in leg;

// Epoch times, not display clocks: a change after midnight is still the same connection.
// A scheduled buffer is not a prediction that the rider will make it.
export function getConnectionWindow(route: Pick<PreviewRoute, 'legs'>, transferLegIndex: number) {
  const walk = route.legs[transferLegIndex];
  const previous = route.legs[transferLegIndex - 1];
  const next = route.legs[transferLegIndex + 1];
  if (walk?.kind !== 'transfer' || !isTransitLeg(previous) || !isTransitLeg(next)) return;
  const known = Number.isFinite(previous.boardTime) && Number.isFinite(next.boardTime) &&
    Number.isFinite(previous.minutes) && previous.minutes >= 0 && Number.isFinite(walk.duration) && walk.duration >= 0;
  return { previous, next, walkMinutes: walk.duration, bufferMinutes: known
    ? Math.floor((next.boardTime - previous.boardTime) / minute - previous.minutes - walk.duration)
    : undefined };
}
