import { createApiQueryClient } from '../../src/lib/query/query-provider';

test('transit search caches results while planning searches and station boards expire immediately', () => {
  const client = createApiQueryClient();
  const policy = (queryKey: string[]) => client.defaultQueryOptions({ queryKey });
  expect(policy(['transit-search', 'backend', 'stations', 'a'])).toMatchObject({
    staleTime: 5 * 60_000, gcTime: 20 * 60_000,
  });
  for (const key of [['planning-places','a'], ['transit','station-board','test']]) {
    expect(policy(key).staleTime).toBe(0);
    expect(policy(key).gcTime).toBe(0);
  }
  for (const key of [['transit','vehicle','51'], ['transit','line-service','51'], ['home-transit','preview','station']]) {
    expect(policy(key).staleTime ?? 0).toBe(0);
    expect(policy(key).refetchInterval).toBeUndefined();
  }
  client.clear();
});
