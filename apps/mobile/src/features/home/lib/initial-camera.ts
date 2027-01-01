import { cameraStorage } from '../data/camera-storage';
type Point = [number,number];
// undefined: permission not checked. null: no eligible saved coordinate.
export type CameraHint = Point | null | undefined;
const retentionMs = 30 * 24 * 60 * 60 * 1000;
const refreshMs = 24 * 60 * 60 * 1000;
let lastWrite = 0;
let saved: {lng:number, lat:number, timestamp:number} | undefined;
export function forgetCamera() { lastWrite = 0; saved = undefined; try { cameraStorage.clear(); } catch { /* private/offline storage */ } }
export function readCamera(): Point | null {
  try {
    const json = cameraStorage.read();
    if (!json) { saved = undefined; lastWrite = 0; return null; }
    const [lng, lat, timestamp] = JSON.parse(json);
    if (Number.isFinite(lng) && Math.abs(lng) <= 180 && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
        Number.isFinite(timestamp) && Date.now()-timestamp >= 0 && Date.now()-timestamp <= retentionMs) { saved = {lng,lat,timestamp}; return [lng,lat]; }
  } catch { /* missing, damaged, or unsupported storage */ }
  forgetCamera();
  return null;
}
export function rememberCamera(lng: number, lat: number, timestamp: number, accuracy: number | null) {
  const now = Date.now();
  if (!Number.isFinite(lng) || Math.abs(lng)>180 || !Number.isFinite(lat) || Math.abs(lat)>90 ||
      !Number.isFinite(timestamp) || now-timestamp<0 || now-timestamp>30_000 ||
      accuracy == null || !Number.isFinite(accuracy) || accuracy<0 || accuracy>75 || now-lastWrite<30_000) return;
  // Camera framing doesn't need exact GPS precision. One overwritten record; never a trail.
  const x = +lng.toFixed(3), y = +lat.toFixed(3);
  if (saved?.lng === x && saved.lat === y && now >= saved.timestamp && now - saved.timestamp < refreshMs) return;
  try { cameraStorage.write(JSON.stringify([x, y, timestamp])); saved = {lng:x,lat:y,timestamp}; lastWrite = now; } catch { /* optional cache */ }
}

const north = 33.35, south = 29.45, west = 34.2, east = 35.9;
const my = (lat:number) => Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI);
export const israelCenter: Point = [(west+east)/2, Math.atan(Math.sinh((my(north)+my(south))*Math.PI))*180/Math.PI];
export function israelZoom(width:number, height:number) {
  return Math.max(0, Math.min(12, Math.log2(Math.min(Math.max(1,width)/(512*((east-west)/360)), Math.max(1,height)/(512*(my(north)-my(south)))))));
}

/** Estimate Web Mercator viewport bounds (512px tile scale) before MapLibre reports its first frame. */
export function viewportBounds(center: Point, zoom: number, width: number, height: number): [number, number, number, number] | undefined {
  const [lng, lat] = center;
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(zoom) || width <= 0 || height <= 0) return;
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const worldSize = 512 * 2 ** zoom;
  const halfLng = (width / 2 / worldSize) * 360;
  const centerY = 0.5 - my(clampedLat);
  const halfY = height / 2 / worldSize;
  const latFromY = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * (180 / Math.PI);
  const bounds: [number, number, number, number] = [
    Math.max(-180, lng - halfLng),
    Math.max(-85, latFromY(centerY + halfY)),
    Math.min(180, lng + halfLng),
    Math.min(85, latFromY(centerY - halfY)),
  ];
  return bounds[0] < bounds[2] && bounds[1] < bounds[3] ? bounds : undefined;
}
