import { createApiQueryClient } from '../../src/lib/query/query-provider';

test('transit search caches results, station boards briefly cache, and planning searches expire immediately', () => {
  const client = createApiQueryClient();
  const policy = (queryKey: string[]) => client.defaultQueryOptions({ queryKey });
  expect(policy(['transit-search', 'backend', 'stations', 'a'])).toMatchObject({
    staleTime: 5 * 60_000, gcTime: 20 * 60_000,
  });
  expect(policy(['transit', 'station-board', 'test'])).toMatchObject({
    staleTime: 30_000, gcTime: 5 * 60_000,
  });
  expect(policy(['planning-places', 'a']).staleTime).toBe(0);
  expect(policy(['planning-places', 'a']).gcTime).toBe(0);
  for (const key of [['transit','vehicle','51'], ['transit','line-service','51'], ['home-transit','preview','station']]) {
    expect(policy(key).staleTime ?? 0).toBe(0);
    expect(policy(key).refetchInterval).toBeUndefined();
  }
  client.clear();
});
