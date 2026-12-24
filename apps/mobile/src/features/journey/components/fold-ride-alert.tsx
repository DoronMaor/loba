import { useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { Icon } from '@/components/icons/icon';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasAction, AtlasNote, atlasCopy as t, isolateTransitValue as iso } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import type { JourneyDisruption } from '@/services/journey/journey';
import { atlas, colors, radii, spacing } from '@/theme/index';

import { AppText } from '@/components/ui/app-text';
import { interfaceDirection } from '@/i18n/interface-locale';
const alertEntrance = FadeInDown.duration(200);

export function FoldRideAlert({ alert, onAcknowledge, position }: {
  alert: JourneyDisruption;
  position?: ViewStyle;
  onAcknowledge: (applyChange?: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const morph = useMorph();
  const direction = interfaceDirection();
  const textAlignment = direction === 'rtl' ? styles.rightText : styles.leftText;

  function closeAlert() {
    setExpanded(false);
    if (!alert.rerouteLine) onAcknowledge(false);
  }

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      {expanded && <Pressable testID="ride-alert-backdrop" accessible={false}
        importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={closeAlert} />}
      <View pointerEvents="box-none" style={[styles.content, position]}>
        {!expanded ? (
          <Animated.View key="trigger" entering={morph.entering} exiting={morph.exiting} style={styles.triggerWrap}>
            <FeedbackPressable
              testID="ride-alert-trigger"
              accessibilityRole="button"
              accessibilityLabel={t('View update: ', 'הצגת עדכון: ') + alert.title}
              accessibilityState={{ expanded: false }}
              accessibilityLiveRegion="polite"
              onPress={() => {
                playHaptic('selection');
                setExpanded(true);
              }}
              style={[styles.trigger, { direction }]}
            >
              <Icon name="bell" size={22} color={colors.white} />
              <AppText variant="atlasFact" style={[styles.triggerText, textAlignment]}>{alert.title}</AppText>
              <Icon name="chevronDown" size={18} color={colors.white} />
            </FeedbackPressable>
          </Animated.View>
        ) : (
          <Animated.View
            key="card"
            testID="ride-alert-card"
            entering={morph.entering ? alertEntrance : undefined}
            exiting={morph.exiting}
            style={[styles.card, { direction }]}
          >
            <View style={styles.cardHeader}>
              <View style={styles.headingWrap}>
                <AppText accessibilityRole="header" variant="atlasSubhead" style={textAlignment}>{alert.title}</AppText>
              </View>
              <FeedbackPressable
                accessibilityRole="button"
                accessibilityLabel={t('Close alert', 'סגירת ההתראה')}
                onPress={() => {
                  playHaptic('selection');
                  closeAlert();
                }}
                style={styles.collapseButton}
              >
                <Icon name="close" size={16} color={atlas.ink} />
              </FeedbackPressable>
            </View>
            <AppText variant="atlasBody" style={textAlignment}>{alert.detail}</AppText>
            <View accessibilityRole="alert">
              <AtlasNote tone="warning">{alert.action}</AtlasNote>
            </View>
            {alert.rerouteLine && <View style={styles.actions}>
                <AtlasAction
                  label={t('Use line ', 'שימוש בקו ') + iso(alert.rerouteLine)}
                  onPress={() => {
                    setExpanded(false);
                    onAcknowledge(true);
                  }}
                />
              <AtlasAction
                secondary
                label={t('Keep original route', 'שמירה על המסלול המקורי')}
                onPress={() => {
                  setExpanded(false);
                  onAcknowledge(false);
                }}
              />
            </View>}
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  content: { alignItems: 'flex-end' },
  triggerWrap: { maxWidth: '100%' },
  rightText: { textAlign: 'right' },
  leftText: { textAlign: 'left' },
  triggerText: { flexShrink: 1, color: colors.white },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.lg,
    backgroundColor: atlas.warning,
    boxShadow: `0px 4px 14px ${colors.shadow}`,
  },
  card: {
    backgroundColor: atlas.paper,
    borderColor: atlas.rule,
    borderWidth: 1,
    alignSelf: 'stretch',
    borderRadius: atlas.radius,
    padding: spacing.md,
    gap: spacing.sm,
    boxShadow: `0px 8px 24px ${colors.shadow}`,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headingWrap: {
    flex: 1,
    minWidth: 0,
  },
  collapseButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    gap: spacing.xs,
  },
});
