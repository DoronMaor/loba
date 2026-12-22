import { cameraStorage } from './camera-storage';
type Point = [number,number];
// undefined: permission not checked. null: no eligible saved coordinate.
export type CameraHint = Point | null | undefined;
const retentionMs = 30 * 24 * 60 * 60 * 1000;
let lastWrite = 0;
export function forgetCamera() { lastWrite = 0; try { cameraStorage.clear(); } catch { /* private/offline storage */ } }
export function readCamera(): Point | null {
  try {
    const json = cameraStorage.read();
    if (!json) return null;
    const [lng, lat, timestamp] = JSON.parse(json);
    if (Number.isFinite(lng) && Math.abs(lng) <= 180 && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
        Number.isFinite(timestamp) && Date.now()-timestamp >= 0 && Date.now()-timestamp <= retentionMs) return [lng,lat];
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
  try { cameraStorage.write(JSON.stringify([+lng.toFixed(3), +lat.toFixed(3), timestamp])); lastWrite = now; } catch { /* optional cache */ }
}

const north = 33.35, south = 29.45, west = 34.2, east = 35.9;
const my = (lat:number) => Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI);
export const israelCenter: Point = [(west+east)/2, Math.atan(Math.sinh((my(north)+my(south))*Math.PI))*180/Math.PI];
export function israelZoom(width:number, height:number) {
  return Math.max(0, Math.min(12, Math.log2(Math.min(Math.max(1,width)/(512*((east-west)/360)), Math.max(1,height)/(512*(my(north)-my(south)))))));
}
