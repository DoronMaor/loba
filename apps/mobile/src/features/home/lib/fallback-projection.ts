// Web Mercator projection as MapLibre for the non-interactive SVG overlay.
function mercatorY(lat: number) {
  const rad = Math.max(-85.051129, Math.min(85.051129, lat)) * Math.PI / 180;
  return (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2;
}
export function projectFallback(point: readonly number[], center: readonly number[], zoom: number, width: number, height: number): [number, number] {
  const world = 512 * 2 ** zoom;
  const dx = ((point[0] - center[0] + 540) % 360) - 180;
  return [width / 2 + dx * world / 360, height / 2 + (mercatorY(point[1]) - mercatorY(center[1])) * world];
}
