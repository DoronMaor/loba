import { useEffect, useState, type ReactNode } from 'react';
import { savedPlacesQuery } from '../../services/places/saved-places-query';
import { AppState } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function createApiQueryClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryDefaults(['planning-places'], { staleTime: 0, gcTime: 0 });
  client.setQueryDefaults(['transit', 'station-board'], { staleTime: 30_000, gcTime: 5 * 60_000 });
  client.setQueryDefaults(['transit-search'], { staleTime: 5 * 60_000, gcTime: 20 * 60_000 });
  return client;
}

export function ApiQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createApiQueryClient);

  useEffect(() => {
    void client.prefetchQuery(savedPlacesQuery);
    if (AppState.currentState != null) focusManager.setFocused(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
