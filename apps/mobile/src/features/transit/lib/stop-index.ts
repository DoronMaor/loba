/** No stop to locate on an ordinary line overview; don't walk the list. */
export function stopIndexById(stops: readonly { id: string }[], id?: string) {
  return id === undefined ? -1 : stops.findIndex(stop => stop.id === id);
}

/** Trip sequences can differ by service pattern. Never match by sequence alone. */
export function stationOccurrence(
  stops: readonly { id: string; stationId?: string | null; stopSequence?: number }[],
  stationId?: string,
  sequence?: string,
) {
  if (!stationId) return -1;
  let match = -1;
  let repeated = false;
  for (const [index, stop] of stops.entries()) {
    if ((stop.stationId === undefined ? stop.id : stop.stationId) !== stationId) continue;
    if (stop.stopSequence !== undefined && String(stop.stopSequence) === sequence) return index;
    if (match !== -1) repeated = true;
    match = index;
  }
  return repeated ? -1 : match;
}
