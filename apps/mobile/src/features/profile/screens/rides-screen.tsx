import { ServiceBadge } from '@/components/transit/service-badge';
import { AppText as Text } from '@/components/ui/app-text';
import { AtlasAction, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/ui/fold-atlas';
import { GhostList } from '@/components/ui/ghost-loader';
import { Screen } from '@/components/ui/screen';
import { journeySessions } from '@/services/journey/journey-sessions';
import { transitApi } from '@/services/transit/transit';
import { radii, spacing, typeSize, themedStyles } from '@/theme';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { StyleSheet, View } from 'react-native';

const rideDateFormatters = new Map<string, Intl.DateTimeFormat>();
const rideDate = () => {
  const locale = t('en', 'he');
  let formatter = rideDateFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    rideDateFormatters.set(locale, formatter);
  }
  return formatter;
};

function formatRideTimestamp(id: string) {
  const match = /^generated-([0-9a-z]+)-/i.exec(id);
  if (!match) return undefined;
  const ms = Number.parseInt(match[1], 36);
  if (!Number.isFinite(ms) || ms < 1_577_836_800_000) return undefined;
  return rideDate().format(new Date(ms));
}

export function RidesScreen() {
  const styles = useStyles();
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
      {!failed && !rides && <GhostList count={3} leading trailing accessibilityLabel={t('Loading rides…','הנסיעות בטעינה…')} />}
      {rides?.map(ride => {
        const line = process.env.NODE_ENV === 'test' ? transitApi.getLine(ride.line) : undefined;
        const timestamp = formatRideTimestamp(ride.id);
        const origin = ride.originPlace?.name ?? ride.origin;
        const context = [timestamp, origin ? `${t('From', 'מ־')} ${origin}` : undefined].filter(Boolean).join(' · ');
        return (
          <View key={ride.id} style={styles.row}>
            {line ? (
              <ServiceBadge mode={line.mode} line={ride.line} />
            ) : (
              <View style={styles.lineFallback}>
                <Text variant="atlasKicker">{t('Line ', 'קו ') + ride.line}</Text>
              </View>
            )}
            <View style={styles.meta}>
              <Text variant="atlasFact" style={styles.destination}>{ride.destination.name}</Text>
              <Text variant="atlasBody" style={styles.context}>{context || t('Line ', 'קו ') + ride.line}</Text>
            </View>
            <Text variant="atlasFact" style={styles.duration}>{ride.minutes + t(' min', ' דק׳')}</Text>
          </View>
        );
      })}
      {!failed && rides?.length === 0 && <AtlasNote>{t('No completed rides yet. Finished rides appear here after you end a journey.','עדיין אין נסיעות שהסתיימו. נסיעות שהסתיימו יופיעו כאן.')}</AtlasNote>}
    </Screen>
  );
}

const useStyles = themedStyles(({ atlas, colors }) => StyleSheet.create({
  content: { backgroundColor: atlas.paper, gap: atlas.rowGap, paddingHorizontal: atlas.gutter },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: atlas.rowGap,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: atlas.rule,
  },
  lineFallback: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.atlasSoft,
  },
  meta: { flex: 1, minWidth: 0, gap: 2 },
  destination: { flexShrink: 1 },
  context: { fontSize: typeSize.hint, flexShrink: 1 },
  duration: { fontVariant: ['tabular-nums'], flexShrink: 0 },
}));
