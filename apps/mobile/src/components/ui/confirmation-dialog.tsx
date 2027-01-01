import { CloseButton } from '@/components/ui/close-button';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { radii, useTheme } from '@/theme';
import { AppText } from './app-text';
import { FeedbackPressable } from './feedback-pressable';
import { atlasCopy as t } from './fold-atlas';

type Props = {
  title: string;
  detail: string;
  action: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmationDialog({ title, detail, action, onCancel, onConfirm }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();

  return (
    <Modal transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onCancel}>
      <View accessibilityViewIsModal onAccessibilityEscape={onCancel} style={[styles.overlay, {
        backgroundColor: colors.overlay,
        paddingVertical: Math.max(insets.top, insets.bottom) + 12,
        paddingHorizontal: Math.max(16, insets.left, insets.right),
      }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.close}>
            <CloseButton accessibilityLabel={t('Close', 'סגירה')} onPress={onCancel} />
          </View>
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <AppText accessibilityRole="header" variant="title" style={styles.center}>{title}</AppText>
            <AppText variant="atlasBody" style={[styles.detail, { color: colors.inkMuted }]}>{detail}</AppText>
            <FeedbackPressable testID="confirmation-action" accessibilityRole="button" onPress={onConfirm}
              style={[styles.button, { backgroundColor: colors.dangerSoft }]}>
              <AppText variant="buttonLabel" style={[styles.center, { color: colors.danger }]}>{action}</AppText>
            </FeedbackPressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 360, maxHeight: '100%', borderRadius: radii.xl, overflow: 'hidden' },
  close: { alignSelf: 'flex-end', marginTop: 6, marginEnd: 6 },
  content: { paddingHorizontal: 20, paddingBottom: 20 },
  center: { textAlign: 'center' },
  detail: { textAlign: 'center', marginHorizontal: 12, marginTop: 6, marginBottom: 20 },
  button: { minHeight: 54, justifyContent: 'center', padding: 14, borderRadius: radii.pill },
});
