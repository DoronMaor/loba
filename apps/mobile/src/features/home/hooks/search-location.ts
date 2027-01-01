import { createContext, useContext, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

// Coarse foreground fix only. Cache keys use the revision, never coordinates.
export type SearchLocation = {lon: number; lat: number; key: number};
export const SearchLocationContext = createContext<SearchLocation | undefined>(undefined);
export function useSearchLocation(enabled = true) {
  const fix = useContext(SearchLocationContext);
  const near = enabled ? fix : undefined;
  const client = useQueryClient();
  useEffect(() => {
    if (!near) return;
    return () => client.removeQueries({
      type: 'inactive',
      predicate: query => query.meta?.searchRevision === near.key,
    });
  }, [client, near]);
  return near;
}
