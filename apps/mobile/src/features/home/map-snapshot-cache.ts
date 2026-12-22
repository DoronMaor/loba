export type SnapshotFrame = {center: [number, number]; zoom: number; width: number; height: number};

// Basemap pixels only. Never store journeys, saved places or precise device fixes on disk.
export function frameKey({center, zoom, width, height}: SnapshotFrame) {
  return [center[0], center[1], zoom, width, height].join(':');
}
export function snapshotCache(create: (frame: SnapshotFrame) => Promise<string>, capacity = 8, maxChars = 6_000_000) {
  const images = new Map<string, string>();
  const jobs = new Map<string, {result:Promise<string>; wanted:Set<() => boolean>}>();
  let chars = 0, queue = Promise.resolve();
  function peek(key: string) {
    const uri = images.get(key);
    if (uri) { images.delete(key); images.set(key, uri); }
    return uri;
  }
  function get(frame: SnapshotFrame, isWanted: () => boolean = () => true) {
    const key = frameKey(frame), hit = peek(key), pending = jobs.get(key);
    if (hit) return Promise.resolve(hit);
    if (pending) { pending.wanted.add(isWanted); return pending.result; }
    if (jobs.size >= 8) return Promise.reject(new Error('Preview queue full'));
    const wanted = new Set([isWanted]);
    // Serialize captures instead of allocating a renderer for each neighboring card.
    const job = queue.then(() => {
      if (![...wanted].some(w => w())) throw new Error('Preview dismissed');
      return create(frame);
    }).then(uri => {
      if (uri.length <= maxChars) {
        images.set(key, uri); chars += uri.length;
        while (images.size > capacity || chars > maxChars) {
          const oldest = images.keys().next().value!;
          chars -= images.get(oldest)!.length; images.delete(oldest);
        }
      }
      return uri;
    }).finally(() => { jobs.delete(key); });
    jobs.set(key, {result:job, wanted});
    queue = job.then(() => {}, () => {});
    return job;
  }
  return { get, peek };
}

// Use the same Web Mercator projection as MapLibre for the non-interactive SVG overlay.
function mercatorY(lat: number) {
  const rad = Math.max(-85.051129, Math.min(85.051129, lat)) * Math.PI / 180;
  return (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2;
}
export function projectSnapshot(point: readonly number[], center: readonly number[], zoom: number, width: number, height: number) {
  const world = 512 * 2 ** zoom;
  const dx = ((point[0] - center[0] + 540) % 360) - 180;
  return [width / 2 + dx * world / 360, height / 2 + (mercatorY(point[1]) - mercatorY(center[1])) * world];
}
export function snapshotBounds(frame: SnapshotFrame): [number, number, number, number] {
  const world = 512 * 2 ** frame.zoom, [lon, lat] = frame.center;
  const y = mercatorY(lat), d = frame.height / 2 / world;
  const latitude = (v: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180 / Math.PI;
  return [lon - 180 * frame.width / world, latitude(y + d), lon + 180 * frame.width / world, latitude(y - d)];
}

// A shared style fetch can remain pending when connectivity changes. Do not stall
// the entire queue, or render a late result after the caller has timed out.
export async function withSnapshotDeadline<T>(work: Promise<T>, onTimeout?: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => { onTimeout?.(); reject(new Error('Snapshot unavailable')); }, 12000);
    })]);
  } finally { clearTimeout(timer); }
}
