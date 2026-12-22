import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/fold-atlas';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet } from 'react-native';
import { atlas } from '@/theme';
import type { Trip } from '@/api';
import { journeySessions } from '@/api/journey-sessions';
import { Screen } from '@/components/screen';

export default function RideHistory() {
  const [rides, setRides] = useState<Trip[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    void journeySessions.listHistory().then((items) => { if (active) setRides(items); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]));
  return (
    <Screen backFallback="/profile" contentStyle={styles.content}>
      <AtlasHeading eyebrow={t('Rider notebook','פנקס הנסיעות')} title={t('My rides','הנסיעות שלי')} />
      {failed && <AtlasAction secondary label={t('Couldn’t load rides. Retry','הנסיעות לא נטענו. ניסיון חוזר')} onPress={() => retry(n => n+1)} />}
      {!failed && !rides && <AtlasNote>{t('Loading rides…','הנסיעות בטעינה…')}</AtlasNote>}
      {rides?.map(ride => <AtlasFact key={ride.id} label={ride.destination.name} value={ride.minutes+t(' min',' דק׳')} detail={t('Line ','קו ')+ride.line} />)}
      {!failed && rides?.length === 0 && <AtlasNote>{t('No completed rides yet. Finished rides appear here after you end a journey.','עדיין אין נסיעות שהסתיימו. נסיעות שהסתיימו יופיעו כאן.')}</AtlasNote>}
    </Screen>
  );
}
const styles = StyleSheet.create({content:{backgroundColor:atlas.paper,gap:atlas.rowGap,paddingHorizontal:atlas.gutter}});
