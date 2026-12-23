import { queryOptions } from '@tanstack/react-query';
import { placesClient } from './places-client';

export const savedPlacesQuery = queryOptions({
  queryKey: ['places', 'saved'] as const,
  queryFn: () => placesClient.getSavedPlaces(),
  staleTime: Infinity,
  gcTime: Infinity,
});
