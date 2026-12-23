import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { Icon } from '@/components/icons/icon';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasAction, AtlasHeading, AtlasNote, atlasCopy as t, isolateTransitValue as iso } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import type { JourneyDisruption } from '@/services/journey/journey';
import { atlas, colors, radii, spacing } from '@/theme/index';

/**
 * Circular map alert notification that expands on press to show the full
 * service update, optional reroute action, and a dismiss button.
 */
export function FoldRideAlert({ alert, onAcknowledge }: {
  alert: JourneyDisruption;
  onAcknowledge: (applyChange?: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const morph = useMorph();

  if (!expanded) {
    return (
      <Animated.View entering={morph.entering} exiting={morph.exiting}>
        <FeedbackPressable
          testID="ride-alert-circle"
          accessibilityRole="button"
          accessibilityLabel={t('Service update: ', 'עדכון שירות: ') + alert.title}
          accessibilityHint={t('Tap to expand and dismiss alert', 'לחצו להרחבה או לסגירת ההתראה')}
          accessibilityState={{ expanded: false }}
          accessibilityLiveRegion="polite"
          onPress={() => {
            playHaptic('selection');
            setExpanded(true);
          }}
          style={styles.circle}
        >
          <Icon name="bell" size={22} color={colors.white} />
          <View pointerEvents="none" style={styles.badgeDot} />
        </FeedbackPressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      testID="ride-alert-card"
      entering={morph.entering}
      exiting={morph.exiting}
      style={styles.card}
    >
      <View style={styles.cardHeader}>
        <View style={styles.headingWrap}>
          <AtlasHeading compact eyebrow={t('Service update', 'עדכון שירות')} title={alert.title} detail={alert.detail} />
        </View>
        <FeedbackPressable
          accessibilityRole="button"
          accessibilityLabel={t('Collapse alert', 'כיווץ ההתראה')}
          onPress={() => {
            playHaptic('selection');
            setExpanded(false);
          }}
          style={styles.collapseButton}
        >
          <Icon name="close" size={16} color={atlas.ink} />
        </FeedbackPressable>
      </View>
      <View accessibilityRole="alert">
        <AtlasNote tone="warning">{alert.action}</AtlasNote>
      </View>
      <View style={styles.actions}>
        {alert.rerouteLine && (
          <AtlasAction
            label={t('Use line ', 'שימוש בקו ') + iso(alert.rerouteLine)}
            onPress={() => {
              setExpanded(false);
              onAcknowledge(true);
            }}
          />
        )}
        <AtlasAction
          secondary
          label={alert.rerouteLine ? t('Keep original route', 'שמירה על המסלול המקורי') : t('Dismiss', 'סגירה')}
          onPress={() => {
            setExpanded(false);
            onAcknowledge(false);
          }}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: atlas.warning,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: `0px 4px 14px ${colors.shadow}`,
  },
  badgeDot: {
    position: 'absolute',
    top: 8,
    end: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brandGreen,
    borderWidth: 1.5,
    borderColor: atlas.warning,
  },
  card: {
    backgroundColor: atlas.paper,
    borderColor: atlas.rule,
    borderWidth: 1,
    borderStartColor: atlas.warning,
    borderStartWidth: 4,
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
    borderRadius: 22,
    backgroundColor: atlas.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    gap: spacing.xs,
  },
});
