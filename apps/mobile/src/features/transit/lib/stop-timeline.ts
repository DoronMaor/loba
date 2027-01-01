import type { Line } from './line-model';

export type TimelineItem = {
  kind: 'section' | 'stop';
  id: string;
  stopIndex: number;
};

// Keep geographic and itinerary indices independent of inserted sticky headings.
export function stopTimeline(stops: Line['stops'], sectionHeight: number) {
  const items: TimelineItem[] = [];
  const headers: number[] = [];
  const positions = stops.map((stop, stopIndex) => {
    // A neutral heading retires the previous restriction without assuming
    // anything about boarding when the feed has no explicit rule.
    if (stop.restriction !== stops[stopIndex - 1]?.restriction) {
      headers.push(items.length);
      items.push({ kind: 'section', id: 'section:' + stop.id, stopIndex });
    }
    const index = items.length;
    items.push({ kind: 'stop', id: stop.id, stopIndex });
    // FlashList adds viewOffset to the target's y position.
    return { index, viewOffset: headers.length ? -sectionHeight : 0 };
  });
  return { items, headers, positions };
}
