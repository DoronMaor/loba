/** Decode the optional first-/last-mile choices carried by planner URLs. */
export function privateRideRequest(pickup?: string, dropoff?: string) {
  return { pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' };
}
