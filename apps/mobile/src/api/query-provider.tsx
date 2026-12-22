import {stationCatalog} from './transit';
import { useEffect, useState, type ReactNode } from 'react';
import { savedPlacesQuery } from './saved-places-query';
import { AppState, Platform } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Catalog queries are reusable across search screens and ordinary navigation.
// Combined service/vehicle/arrivals responses keep the shorter operational window.
export function createApiQueryClient() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
  for (const prefix of [['planning-places'], ['transit-search']]) {
    client.setQueryDefaults(prefix, { staleTime: 30 * 60_000 });
  }
  return client;
}

export function ApiQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createApiQueryClient);

  useEffect(() => {
    void stationCatalog.hydrate(); // disk only; no GPS or provider call at app startup
    void client.prefetchQuery(savedPlacesQuery);
    if (Platform.OS === 'web') return;
    if (AppState.currentState != null) focusManager.setFocused(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
