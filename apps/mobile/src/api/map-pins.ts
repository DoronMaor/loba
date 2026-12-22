import type { Place } from './index';

export type Point = [number, number];
export const validPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 &&
  p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const pins = new Map<string, Place>();
const session = Math.random().toString(36).slice(2);
let serial = 0;
export function restorePin(id: unknown, point: unknown, label?: unknown) {
  if (typeof id !== 'string' || !/^pin-[a-z0-9]+-[0-9]+$/.test(id) || !validPoint(point)) return;
  const place: Place = { id, name: typeof label === 'string' && label.trim() ? label.trim() : 'Saved location', detail: '', coordinates: [...point] };
  pins.set(id, place);
  return place;
}
export const findPin = (id: unknown) => typeof id === 'string' ? pins.get(id) : undefined;
export const makePin = (point: Point, address: string) => restorePin('pin-' + session + '-' + ++serial, point, address);
