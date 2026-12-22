import { useEffect, useState, type ReactNode } from 'react';
import { savedPlacesQuery } from './saved-places-query';
import { AppState, Platform } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function ApiQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: false } },
  }));

  useEffect(() => {
    void client.prefetchQuery(savedPlacesQuery);
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
