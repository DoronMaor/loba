import { createWriteQueue } from '../../src/lib/storage/write-queue';

test('ordered writes survive a failure and release waiting readers', async () => {
  const writes = createWriteQueue();
  const seen: string[] = [];
  const first = writes.run(async () => { seen.push('first'); throw new Error('write failed'); });
  const second = writes.run(async () => { seen.push('second'); return 42; });
  const reader = writes.settled().then(() => seen.push('read'));
  await expect(first).rejects.toThrow('write failed');
  await expect(second).resolves.toBe(42);
  await reader;
  expect(seen).toEqual(['first', 'second', 'read']);
});
