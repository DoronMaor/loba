import { createApiQueryClient } from '../src/api/query-provider';

test('static catalog lookups outlive departure boards without enabling polling', () => {
  const client = createApiQueryClient();
  const policy = (queryKey: string[]) => client.defaultQueryOptions({ queryKey });
  for (const key of [['transit-search','stations','a'], ['planning-places','a'], ['home-transit','nearby','sample-area']]) {
    expect(policy(key).staleTime).toBe(30 * 60_000);
  }
  for (const key of [['transit','vehicle','51'], ['transit','line-service','51'], ['home-transit','preview','station']]) {
    expect(policy(key).staleTime).toBe(30_000);
    expect(policy(key).refetchInterval).toBeUndefined();
  }
  client.clear();
});
