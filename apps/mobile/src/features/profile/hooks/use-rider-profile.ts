import { confirmSelection } from '@/components/ui/selection-feedback';
import { useIsFocused } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileApi, type RiderProfile, type FavoriteKind } from '@/features/profile/api/profile';
import { Alert } from 'react-native';

const profileKey = ['rider-profile'] as const;

export function useRiderProfile() {
  const client = useQueryClient();
  const focused = useIsFocused();
  const query = useQuery({
    queryKey: profileKey,
    queryFn: () => profileApi.getProfile(),
    enabled: focused,
    staleTime: 0,
    gcTime: 0,
    networkMode: 'always',
  });
  const mutation = useMutation({
    mutationKey: profileKey,
    gcTime: 0,
    scope: { id: 'rider-profile' },
    networkMode: 'always',
    mutationFn: (write: () => Promise<RiderProfile>) => write(),
    onSuccess: updated => client.setQueryData(profileKey, updated),
  });
  const busy = query.isFetching || mutation.isPending;
  const error = query.isError ? 'Could not load preferences.'
    : mutation.isError ? 'Could not save changes. Try again.' : undefined;
  function save(write: () => Promise<RiderProfile>) {
    if (!focused || !query.data || query.isFetching || client.isMutating({ mutationKey: profileKey })) return;
    mutation.mutate(write);
  }
  return { profile: query.data, busy, error, save, reload: () => void query.refetch() };
}

export function useFavorite(kind: FavoriteKind, id: string) {
  const { profile, error, save, reload } = useRiderProfile();
  const selected = (kind === 'line' ? profile?.favoriteLines : profile?.favoriteStations)?.includes(id) ?? false;
  const toggle = () => {
    if (error && !profile) { Alert.alert('Favorites unavailable', error); reload(); return; }
    void save(async () => {
      try { const next = await profileApi.setFavorite(kind, id, !selected);
        if ((kind === 'line' ? next.favoriteLines : next.favoriteStations).includes(id) !== selected) confirmSelection();
        return next; }
      catch (err) { Alert.alert('Could not save favorite', 'Your favorite was not changed.', [{text:'Cancel',style:'cancel'},{text:'Retry',onPress:toggle}]); throw err; }
    });
  };
  return [selected, toggle] as const;
}
