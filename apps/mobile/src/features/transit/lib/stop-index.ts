/** No stop to locate on an ordinary line overview; don't walk the list. */
export function stopIndexById(stops: readonly { id: string }[], id?: string) {
  return id === undefined ? -1 : stops.findIndex(stop => stop.id === id);
}
