import type { Place } from './index';

export type Point = [number, number];
export const validPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 &&
  p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const pins = new Map<string, Place>();
// Only visible plans and the two explicit shortcuts retain pins outside this small browsing cache.
const retained = new Map<string, number>();
const limit = 32;
function trim() {
  let temporary = pins.size - retained.size;
  for (const id of pins.keys()) {
    if (temporary <= limit) break;
    if (!retained.has(id)) { pins.delete(id); temporary--; }
  }
}
export function retainPin(id?: string) {
  if (!id || !pins.has(id)) return () => {};
  retained.set(id, (retained.get(id) ?? 0) + 1);
  return () => {
    const count = (retained.get(id) ?? 1) - 1;
    if (count) retained.set(id, count); else retained.delete(id);
    trim();
  };
}
const session = Math.random().toString(36).slice(2);
let serial = 0;
export function restorePin(id: unknown, point: unknown, label?: unknown) {
  if (typeof id !== 'string' || !/^pin-[a-z0-9]+-[0-9]+$/.test(id) || !validPoint(point)) return;
  const place: Place = { id, name: typeof label === 'string' && label.trim() ? label.trim() : 'Saved location', detail: '', coordinates: [...point] };
  pins.delete(id);
  pins.set(id, place);
  trim();
  return place;
}
export const findPin = (id: unknown) => typeof id === 'string' ? pins.get(id) : undefined;
export const makePin = (point: Point, address: string) => restorePin('pin-' + session + '-' + ++serial, point, address);
