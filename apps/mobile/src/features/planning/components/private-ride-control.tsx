import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { atlas, colors, spacing, typography } from '@/theme/index';
import type { ReactNode } from 'react';
import Slider from '@react-native-assets/slider';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { rideChipTouchSize } from '../lib/ride-chip-metrics';
import { ExpandableRideChip } from './expandable-ride-chip';
import { useMorph } from '@/animations/use-morph';
import { confirmSelection } from '@/components/ui/selection-feedback';

const min = 5;
const max = 35;
const step = 5;

function clamp(minutes: number) {
  return Math.max(min, Math.min(max, minutes));
}

export function PrivateRideControl({ direction, enabled, onToggle, timing, children }: {
  children?: ReactNode;
  direction: 'to' | 'from';
  enabled: boolean;
  onToggle: (value: boolean) => void;
  timing?: { minutes: number; onChange: (minutes: number) => void };
}) {
  const morph = useMorph();
  const label = t(`Private ride ${direction} transit`,direction==='to' ? 'הסעה לתחנה' : 'הסעה מהתחנה');
  return (
    <Animated.View layout={morph.layout} style={styles.group}>
      <Animated.View layout={morph.layout} style={styles.chipRow}>
        {children}
        <ExpandableRideChip label={t('Private ride','הסעה פרטית')} active={enabled} dashed={!enabled} role="switch"
          accessibilityLabel={label} surfaceID={'private-ride-' + direction + '-surface'}
          onPress={() => { confirmSelection(); onToggle(!enabled); }}>
          {color => (<Svg width={14} height={14} viewBox="0 0 24 24">
                <Path d="m4 11 2-5h12l2 5m-16 0h16v7H4zm2 7v2m12-2v2M7 14h1m8 0h1" fill="none" stroke={color} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>)}
        </ExpandableRideChip>
      </Animated.View>
      {timing && (
        <Animated.View
          testID={'private-ride-' + direction + '-panel'} layout={morph.layout}
          style={styles.clip}
          pointerEvents={enabled ? 'auto' : 'none'}
          accessibilityElementsHidden={!enabled}
          importantForAccessibility={enabled ? 'auto' : 'no-hide-descendants'}
          aria-hidden={!enabled}
        >
          {enabled && <Animated.View entering={morph.entering} exiting={morph.exiting} style={styles.revealBody}>
            <TimeSlider {...timing} />
          </Animated.View>}
        </Animated.View>
      )}
    </Animated.View>
  );
}

function TimeSlider({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  return (
    <View style={styles.sliderArea}>
      <View style={styles.sliderHeader}><Text style={styles.caption}>{t('Time to reach transit','זמן הגעה לתחנה')}</Text><Text style={styles.value}>{t(`${minutes} min`,`${minutes} דק׳`)}</Text></View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('Time to reach transit','זמן הגעה לתחנה')} accessibilityHint={t('Adjust in five-minute steps','שינוי בקפיצות של חמש דקות')}
        accessibilityValue={{ min, max, now: minutes, text: t(`${minutes} minutes`,`${minutes} דקות`) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          if (action === 'increment' || action === 'decrement') onChange(clamp(minutes + (action === 'increment' ? step : -step)));
        }}
        style={styles.touchTrack}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Slider value={minutes} onValueChange={onChange} minimumValue={min} maximumValue={max}
            step={step} thumbSize={24} trackHeight={4}
            style={{height: rideChipTouchSize}} thumbStyle={styles.knob} thumbTintColor={colors.surface}
            minimumTrackTintColor={colors.dark} maximumTrackTintColor={colors.controlBorder} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 0 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  clip: { overflow: 'hidden' },
  revealBody: { flexShrink: 0, width: '100%', paddingBottom: spacing.xs },
  sliderArea: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderRadius: atlas.radius, backgroundColor: atlas.soft },
  sliderHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between', alignItems: 'baseline' },
  caption: { ...typography.description, flexShrink: 1 },
  value: { ...typography.body, fontVariant: ['tabular-nums'] },
  touchTrack: { paddingHorizontal: spacing.xs },
  knob: { borderWidth: 2, borderColor: colors.dark, boxShadow: `0px 2px 6px ${colors.shadowLight}` },
});
