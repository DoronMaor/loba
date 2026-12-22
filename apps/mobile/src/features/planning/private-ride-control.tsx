import { interfaceIsRTL } from '@/theme/interface-locale';
import { atlasCopy as t } from '@/components/fold-atlas';
import { colors, radii, spacing, typography } from '@/theme';
import { useMemo, useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { rideChipTouchSize } from './ride-chip-metrics';
import { ExpandableRideChip } from './expandable-ride-chip';
import { useMorph } from '@/animations/use-morph';
import { confirmSelection } from '@/components/selection-feedback';

const min = 5;
const max = 35;
const step = 5;
const trackInset = 12;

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
            <TimeSlider {...timing} enabled />
          </Animated.View>}
        </Animated.View>
      )}
    </Animated.View>
  );
}

function TimeSlider({ enabled, minutes, onChange }: { enabled: boolean; minutes: number; onChange: (minutes: number) => void }) {
  const width = useRef(0);
  const start = useRef(0);
  const responder = useMemo(() => {
    function choose(x: number) {
      if (width.current <= trackInset * 2) return;
      const distance = interfaceIsRTL() ? width.current - x : x;
      const fraction = (distance - trackInset) / (width.current - trackInset * 2);
      onChange(clamp(min + Math.round(fraction * (max - min) / step) * step));
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        start.current = event.nativeEvent.locationX;
        choose(start.current);
      },
      onPanResponderMove: (_, gesture) => choose(start.current + gesture.dx),
    });
  }, [onChange]);

  const fill: `${number}%` = `${(minutes - min) / (max - min) * 100}%`;
  const keyboard = {
    onKeyDown(event: { key?: string; nativeEvent?: { key: string }; preventDefault: () => void }) {
      const key = event.nativeEvent?.key ?? event.key;
      const decrease = interfaceIsRTL() ? 'ArrowRight' : 'ArrowLeft';
      const increase = interfaceIsRTL() ? 'ArrowLeft' : 'ArrowRight';
      const next = key === 'Home' ? min : key === 'End' ? max
        : key === decrease || key === 'ArrowDown' ? minutes - step
        : key === increase || key === 'ArrowUp' ? minutes + step : undefined;
      if (next === undefined) return;
      event.preventDefault();
      onChange(clamp(next));
    },
  };
  return (
    <View style={styles.sliderArea}>
      <View style={styles.sliderHeader}><Text style={styles.caption}>{t('Time to reach transit','זמן הגעה לתחנה')}</Text><Text style={styles.value}>{t(`${minutes} min`,`${minutes} דק׳`)}</Text></View>
      <View
        {...responder.panHandlers}
        {...keyboard}
        accessible
        tabIndex={enabled ? 0 : -1}
        accessibilityRole="adjustable"
        accessibilityLabel={t('Time to reach transit','זמן הגעה לתחנה')} accessibilityHint={t('Adjust in five-minute steps','שינוי בקפיצות של חמש דקות')}
        accessibilityValue={{ min, max, now: minutes, text: t(`${minutes} minutes`,`${minutes} דקות`) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          if (action === 'increment' || action === 'decrement') onChange(clamp(minutes + (action === 'increment' ? step : -step)));
        }}
        onLayout={(event) => { width.current = event.nativeEvent.layout.width; }}
        style={styles.touchTrack}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: fill }]} />
          <View style={[styles.knob, { start: fill }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 0 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2 },
  clip: { overflow: 'hidden' },
  revealBody: { flexShrink: 0, width: '100%', paddingBottom: spacing.xs },
  sliderArea: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  sliderHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between', alignItems: 'baseline' },
  caption: { ...typography.description, flexShrink: 1 },
  value: { ...typography.body, fontVariant: ['tabular-nums'] },
  touchTrack: { minHeight: rideChipTouchSize, paddingHorizontal: trackInset, justifyContent: 'center' },
  track: { height: 4, backgroundColor: colors.controlBorder, borderRadius: radii.pill },
  fill: { height: 4, backgroundColor: colors.dark, borderRadius: radii.pill },
  knob: { position: 'absolute', top: -7, marginStart: -9, width: 18, height: 18, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.dark },
});
