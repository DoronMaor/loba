import { StyleSheet } from 'react-native';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasHeading, atlasCopy } from '@/components/ui/fold-atlas';
import type { JourneyDisruption } from '@/services/journey/journey';
import { atlas } from '@/theme/index';

/** Compact counterpart of the field note. Opening it never acknowledges the alert. */
export function FoldRideAlert({ alert, onPress }: { alert: JourneyDisruption; onPress: () => void }) {
  const label = atlasCopy('Review service update', 'בדיקת עדכון השירות');
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={label + '. ' + alert.detail}
    accessibilityLiveRegion="polite" onPress={onPress} style={styles.wrap}>
    <AtlasHeading compact eyebrow={atlasCopy('Sample service update', 'עדכון שירות לדוגמה')} title={label} detail={alert.detail}/>
  </FeedbackPressable>;
}
const styles = StyleSheet.create({ wrap: { backgroundColor: atlas.paper, padding: atlas.gutter,
  minHeight: atlas.touch, borderStartColor: atlas.warning, borderStartWidth: 4, borderRadius: atlas.radius } });
