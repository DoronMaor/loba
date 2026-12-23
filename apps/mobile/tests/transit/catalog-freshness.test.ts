import { createApiQueryClient } from '../../src/lib/query/query-provider';

test('searches and station boards expire immediately without background polling', () => {
  const client = createApiQueryClient();
  const policy = (queryKey: string[]) => client.defaultQueryOptions({ queryKey });
  for (const key of [['transit-search','stations','a'], ['planning-places','a'], ['transit','station-board','test']]) {
    expect(policy(key).staleTime).toBe(0);
    expect(policy(key).gcTime).toBe(0);
  }
  for (const key of [['transit','vehicle','51'], ['transit','line-service','51'], ['home-transit','preview','station']]) {
    expect(policy(key).staleTime ?? 0).toBe(0);
    expect(policy(key).refetchInterval).toBeUndefined();
  }
  client.clear();
});
