import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/app-text';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { colors, spacing, typography } from '@/theme';
import { useLocationStatus } from './use-device-location';

export function HomeLocationPending() {
  const { status, retry } = useLocationStatus();
  const [slow, setSlow] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [retryCount, status]);
  const denied = status === 'denied';
  const needsAction = denied || status === 'unavailable' || slow;
  return <View style={styles.surface}>
    <AppText style={typography.sectionTitle} accessibilityLiveRegion="polite">
      {denied ? 'Location is off' : status === 'unavailable' ? 'Location unavailable' : 'Finding your location…'}
    </AppText>
    {needsAction && <>
      <AppText style={[typography.description, styles.center]}>
        {denied ? 'Allow location in settings, or search for a place.' : 'Check that location is on, or search for a place.'}
      </AppText>
      <FeedbackPressable accessibilityRole="button" style={styles.action} onPress={() => {
        if (denied && Platform.OS !== 'web') void Linking.openSettings().catch(() => retry());
        else { setRetryCount(n => n + 1); retry(); }
      }}><AppText style={typography.cardTitle}>{denied && Platform.OS !== 'web' ? 'Open settings' : 'Try again'}</AppText></FeedbackPressable>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  surface: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg,
    gap: spacing.sm, paddingHorizontal: spacing.xl },
  center: { textAlign: 'center' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
});
