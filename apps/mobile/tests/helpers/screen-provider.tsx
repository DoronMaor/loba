import { ApiQueryProvider } from '../../src/lib/query/query-provider';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

// GTFS details normally stay cached for 20 minutes. Release those timers
// after the screen unmounts without changing the cache policy under test.
const clients = new Set<QueryClient>();
function TrackClient() {
  const client = useQueryClient();
  useEffect(() => { clients.add(client); }, [client]);
  return null;
}
export function ScreenProvider({children}: {children: ReactNode}) {
  return <ApiQueryProvider><TrackClient />{children}</ApiQueryProvider>;
}
afterEach(() => {
  for (const client of clients) client.clear();
  clients.clear();
});
