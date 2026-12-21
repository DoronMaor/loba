import { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { buttons, colors, radii, spacing, typography } from '../../theme';

export function FontLabResults({ english, hebrew }: { english?: string; hebrew?: string }) {
  const ready = Boolean(english && hebrew);
  const summary = `Loba font picks\nEnglish: ${english || 'Not chosen'}\nHebrew: ${hebrew || 'Not chosen'}`;
  const [feedback, setFeedback] = useState<{ summary: string; note: string }>();
  const web = Platform.OS === 'web';
  const selectHint = 'Select the text above to copy it, then paste it into your chat with Dot.';

  async function handoff() {
    if (!ready) return;
    setFeedback(undefined);
    try {
      if (web) {
        if (!globalThis.navigator?.clipboard?.writeText) {
          setFeedback({ summary, note: selectHint });
          return;
        }
        await globalThis.navigator.clipboard.writeText(summary);
        setFeedback({ summary, note: 'Copied. Paste your picks into your chat with Dot.' });
      } else {
        await Share.share({ message: summary });
        // Android does not distinguish cancel from share. Never imply delivery.
      }
    } catch {
      setFeedback({ summary, note: selectHint });
    }
  }

  const label = web ? 'Copy font picks' : 'Share font picks';
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={typography.sectionTitle}>Your picks</Text>
      <Text selectable style={styles.summary}>{summary}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !ready }}
        disabled={!ready} onPress={handoff} style={[buttons.primary, !ready && styles.disabled]}>
        <Text style={[typography.buttonLabel, !ready && styles.disabledLabel]}>{label}</Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={typography.description}>
        {feedback?.summary === summary ? feedback.note : ready
          ? 'Paste your picks into your chat with Dot.' : 'Choose a font for each language first.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, padding: spacing.lg, gap: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.xl },
  summary: { ...typography.body, lineHeight: 23 },
  disabled: { backgroundColor: colors.surfaceMuted },
  disabledLabel: { color: colors.inkMuted },
});
