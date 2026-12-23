export const wheelRowHeight = 46;

export const scaledWheelRow = (fontScale: number) => Math.ceil(wheelRowHeight * Math.max(1, fontScale || 1));

export type WheelProps = {
  rowHeight?: number;
  label: 'Hours' | 'Minutes';
  value: number;
  onChange: (next: number) => void;
};

export function wrapRow(row: number, count: number) {
  return ((row % count) + count) % count;
}

export function timeOptions(count: number) {
  // One adjacent value at each end lets a single detent cross midnight.
  return Array.from({ length: count + 2 }, (_, index) => ({
    value: index - 1, label: String(wrapRow(index - 1, count)).padStart(2, '0'),
  }));
}
