import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/ui/fold-atlas';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { StyleSheet } from 'react-native';
import { atlas } from '@/theme';
import { journeySessions } from '@/services/journey/journey-sessions';
import { Screen } from '@/components/ui/screen';

export function RidesScreen() {
  const focused = useIsFocused();
  const { data: rides, isError: failed, refetch } = useQuery({
    queryKey: ['ride-history'],
    queryFn: () => journeySessions.listHistory(),
    enabled: focused,
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <Screen backFallback="/profile" contentStyle={styles.content}>
      <AtlasHeading eyebrow={t('Rider notebook','פנקס הנסיעות')} title={t('My rides','הנסיעות שלי')} />
      {failed && <AtlasAction secondary label={t('Couldn’t load rides. Retry','הנסיעות לא נטענו. ניסיון חוזר')} onPress={() => void refetch()} />}
      {!failed && !rides && <AtlasNote>{t('Loading rides…','הנסיעות בטעינה…')}</AtlasNote>}
      {rides?.map(ride => <AtlasFact key={ride.id} label={ride.destination.name} value={ride.minutes+t(' min',' דק׳')} detail={t('Line ','קו ')+ride.line} />)}
      {!failed && rides?.length === 0 && <AtlasNote>{t('No completed rides yet. Finished rides appear here after you end a journey.','עדיין אין נסיעות שהסתיימו. נסיעות שהסתיימו יופיעו כאן.')}</AtlasNote>}
    </Screen>
  );
}
const styles = StyleSheet.create({content:{backgroundColor:atlas.paper,gap:atlas.rowGap,paddingHorizontal:atlas.gutter}});
