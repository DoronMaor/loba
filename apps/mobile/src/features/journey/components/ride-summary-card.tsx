import { StyleSheet, useWindowDimensions, View, type ViewProps } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { radii, spacing, themedStyles } from '@/theme/index';

export function RideSummaryCard({
  arrival,
  arrivalLabel,
  durationLabel,
  meta,
  testID,
  onLayout,
}: {
  arrival: string;
  arrivalLabel: string;
  durationLabel: string;
  meta: string;
  testID?: string;
  onLayout?: ViewProps['onLayout'];
}) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  return (
    <View testID={testID} style={styles.card} onLayout={onLayout}>
      <View style={[styles.metrics, fontScale > 1.3 && styles.stackedMetrics]}>
        <View style={styles.arrivalMetric}>
          <Text variant="atlasFact" style={styles.arrivalTime}>{arrival}</Text>
          <Text variant="atlasKicker">{arrivalLabel}</Text>
        </View>
        <Text variant="atlasFact" style={styles.durationValue}>{durationLabel}</Text>
      </View>
      <Text accessibilityLiveRegion="polite" variant="atlasKicker">{meta}</Text>
    </View>
  );
}

const useStyles = themedStyles(({ atlas }) => StyleSheet.create({
  card: {
    backgroundColor: atlas.paper,
    borderColor: atlas.rule,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: 2,
  },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  stackedMetrics: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  arrivalMetric: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.xs,
    flexShrink: 1,
  },
  arrivalTime: {
    fontVariant: ['tabular-nums'],
  },
  durationValue: {
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
}));
