import {frameKey, projectSnapshot, snapshotBounds, snapshotCache, type SnapshotFrame} from '../src/features/home/map-snapshot-cache';
const frame: SnapshotFrame = {center:[34.78,32.08], zoom:13.75, width:340, height:210};

test('two simultaneous cards and repeated Back navigation need one snapshot and zero additional renders', async () => {
  const paint = jest.fn(async() => 'cached PNG');
  const c = snapshotCache(paint);
  const visits = [c.get(frame), c.get({...frame})];
  expect(await Promise.all(visits)).toEqual(['cached PNG', 'cached PNG']);
  for (let i=0;i<20;i++) await c.get({...frame});
  expect(paint).toHaveBeenCalledTimes(1);
  expect(c.peek(frameKey(frame))).toBe('cached PNG');
});

test('distinct viewport, exact coordinates, and zoom invalidate; small cache evicts the oldest', async () => {
  const changedFrame = {...frame, width:400}, other = {...frame, zoom:16};
  const paint = jest.fn(async (f: SnapshotFrame) => 'abc');
  const c = snapshotCache(paint, 2, 6);
  await c.get(frame); await c.get(other); await c.get(frame);
  await c.get(changedFrame);
  expect(c.peek(frameKey(other))).toBeUndefined();
  expect(c.peek(frameKey(frame))).toBe('abc');
  await c.get({...frame, center:[34.79,32.08]});
  expect(paint).toHaveBeenCalledTimes(4);
});

test('failed images are retryable and images over byte budget are not retained', async () => {
  const paint = jest.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce('0123456789').mockResolvedValue('ok');
  const c = snapshotCache(paint, 2, 4);
  await expect(c.get(frame)).rejects.toThrow('offline');
  expect(await c.get(frame)).toBe('0123456789');
  expect(c.peek(frameKey(frame))).toBeUndefined();
  expect(await c.get(frame)).toBe('ok');
});
test('snapshot bounds and overlays match center and corners at actual Mercator scale', () => {
  const [w,s,e,n] = snapshotBounds(frame);
  const project = (p: number[]) => projectSnapshot(p, frame.center, frame.zoom, frame.width, frame.height);
  expect(project(frame.center)).toEqual([170,105]);
  const nw=project([w,n]), se=project([e,s]);
  expect(nw[0]).toBeCloseTo(0);expect(nw[1]).toBeCloseTo(0);
  expect(se[0]).toBeCloseTo(340);expect(se[1]).toBeCloseTo(210);
});
test('queued offscreen work is skipped; duplicate requests stay alive if another card still needs the image', async () => {
  const paint = jest.fn(async () => 'pixels');
  const c = snapshotCache(paint);
  const discarded = c.get(frame, () => false);
  const otherFrame = {...frame, zoom:14};
  const shared = c.get(otherFrame, () => false);
  const kept = c.get(otherFrame, () => true);
  await expect(discarded).rejects.toThrow('dismissed');
  expect(await Promise.all([shared,kept])).toEqual(['pixels','pixels']);
  expect(paint).toHaveBeenCalledTimes(1);
});
