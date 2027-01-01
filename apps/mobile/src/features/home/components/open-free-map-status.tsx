import { typeSize, typeWeight } from '@/theme/typography';
import { themedStyles } from '@/theme/index';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';

export function OpenFreeMapStatus({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const styles = useStyles();
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.overlay]}>
      <View style={styles.card}>
        <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
        {onRetry && <FeedbackPressable
          accessibilityRole="button"
          onPress={onRetry}
          style={styles.link}
        >
          <Text style={styles.linkText}>Retry map</Text>
        </FeedbackPressable>}
      </View>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  overlay: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { maxWidth: 300, backgroundColor: colors.surface, borderRadius: 16, padding: 16 },
  message: { color: colors.ink, fontSize: typeSize.body },
  link: { minHeight: 48, justifyContent: 'center' },
  linkText: { color: colors.ink, fontWeight: typeWeight.bold },
}));
