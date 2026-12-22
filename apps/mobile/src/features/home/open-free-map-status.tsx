import { typeSize, typeWeight } from '@/theme/typography';
import { colors } from '@/theme';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { FeedbackPressable } from '@/components/feedback-pressable';

export function OpenFreeMapStatus({ message }: { message: string }) {
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.overlay]}>
      <View style={styles.card}>
        <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
        <FeedbackPressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL('https://openfreemap.org/quick_start/')}
          style={styles.link}
        >
          <Text style={styles.linkText}>Open map demo in browser</Text>
        </FeedbackPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { maxWidth: 300, backgroundColor: colors.surface, borderRadius: 16, padding: 16 },
  message: { color: colors.ink, fontSize: typeSize.body },
  link: { minHeight: 48, justifyContent: 'center' },
  linkText: { color: colors.accent, fontWeight: typeWeight.bold },
});
