import { confirmSelection } from '@/components/selection-feedback';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { profileApi, type RiderProfile, type FavoriteKind } from '@/api/profile';
import { Alert } from 'react-native';

// Re-read on focus so changes made on another screen are reflected on return.
export function useRiderProfile() {
  const [profile, setProfile] = useState<RiderProfile>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();
  const version = useRef(0);
  const locked = useRef(true);
  const load = useCallback(() => {
    const v = ++version.current;
    locked.current = true; setBusy(true); setProfile(undefined); setError(undefined);
    void profileApi.getProfile().then(p => {
      if (version.current === v) setProfile(p);
    }, () => { if (version.current === v) setError('Could not load preferences.'); })
      .finally(() => { if (version.current === v) { locked.current = false; setBusy(false); } });
  }, []);
  useFocusEffect(useCallback(() => { load(); return () => { version.current++; locked.current = true; }; }, [load]));
  async function save(request: () => Promise<RiderProfile>) {
    if (locked.current || !profile) return;
    const v = ++version.current;
    locked.current = true; setBusy(true); setError(undefined);
    try {
      const updated = await request();
      if (v === version.current) setProfile(updated);
    } catch {
      if (v === version.current) setError('Could not save changes. Try again.');
    } finally {
      if (v === version.current) { locked.current = false; setBusy(false); }
    }
  }
  return { profile, busy, error, save, reload: load };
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
