export const wheelRowHeight = 46;

export type WheelProps = {
  label: 'Hours' | 'Minutes';
  value: number;
  onChange: (next: number) => void;
};

export function wrapRow(row: number, count: number) {
  'worklet';
  return ((row % count) + count) % count;
}

// Use a longer glide for fast flicks and almost no momentum for fine adjustments.
export function snapRow(position: number, velocityY: number) {
  'worklet';
  const speed = Math.abs(velocityY);
  const seconds = Math.min(0.24, speed / 8000);
  const travel = Math.min(30, speed * seconds / wheelRowHeight);
  return Math.round(position - Math.sign(velocityY) * travel);
}
