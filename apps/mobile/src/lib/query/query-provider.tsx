import {stationCatalog} from '../../services/transit/transit';
import { useEffect, useState, type ReactNode } from 'react';
import { savedPlacesQuery } from '../../services/places/saved-places-query';
import { AppState } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function createApiQueryClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const prefix of [['planning-places'], ['transit', 'station-board']]) {
    client.setQueryDefaults(prefix, { staleTime: 0, gcTime: 0 });
  }
  client.setQueryDefaults(['transit-search'], { staleTime: 5 * 60_000, gcTime: 20 * 60_000 });
  return client;
}

export function ApiQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createApiQueryClient);

  useEffect(() => {
    void stationCatalog.hydrate(); // disk only; no GPS or provider call at app startup
    void client.prefetchQuery(savedPlacesQuery);
    if (AppState.currentState != null) focusManager.setFocused(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
