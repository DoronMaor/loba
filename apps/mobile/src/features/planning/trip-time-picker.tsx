import { colors, radii, typography } from '@/theme';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, currentMinute, dayLabel, parseTime, type TripTime } from '@/api/trip-time';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { PlanningButton } from './planning-ui';

export function TripTimePicker({ schedule, onChange, close }: {
  schedule?: TripTime;
  onChange: (value?: TripTime) => void;
  close: () => void;
}) {
  const { bottom, top } = useSafeAreaInsets();
  const [now] = useState(currentMinute);
  const initial = new Date(Math.max(now, schedule?.at ?? now));
  const [day, setDay] = useState(initial.getTime());
  const [mode, setMode] = useState(schedule?.mode ?? 'depart');
  const [hours, setHours] = useState(String(initial.getHours()).padStart(2, '0'));
  const [minutes, setMinutes] = useState(String(initial.getMinutes()).padStart(2, '0'));
  const [error, setError] = useState('');
  function apply() {
    const at = parseTime(day, hours, minutes);
    if (typeof at === 'string') return setError(at);
    onChange({ mode, at });
  }

  return (
    <Modal transparent animationType="none" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.overlay, { paddingTop: top }]}>
        <View style={styles.panel} accessibilityViewIsModal onAccessibilityEscape={close}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: Math.max(20, bottom) }]}>
            <View style={styles.row}>
              <Text accessibilityRole="header" style={styles.heading}>Trip time</Text>
              <FeedbackPressable accessibilityRole="button" onPress={close} style={styles.link}><Text style={styles.label}>Cancel</Text></FeedbackPressable>
            </View>
            <View style={styles.row}>
              {(['depart', 'arrive'] as const).map((value) => (
                <FeedbackPressable key={value} accessibilityRole="button" accessibilityState={{ selected: mode === value }}
                  onPress={() => setMode(value)} style={[styles.choice, mode === value && styles.active]}>
                  <Text style={[styles.label, mode === value && styles.light]}>{value === 'depart' ? 'Depart at' : 'Arrive by'}</Text>
                </FeedbackPressable>
              ))}
            </View>
            <View style={styles.days}>
              {Array.from({ length: 8 }, (_, index) => {
                const date = addDays(now, index);
                const selected = new Date(day).toDateString() === new Date(date).toDateString();
                return (
                  <FeedbackPressable key={date} accessibilityRole="button" accessibilityState={{ selected }}
                    onPress={() => { setDay(date); setError(''); }} style={[styles.day, selected && styles.active]}>
                    <Text style={[styles.date, selected && styles.light]}>{dayLabel(date, now)}</Text>
                  </FeedbackPressable>
                );
              })}
            </View>
            <Text style={styles.hint}>Local time · 24-hour clock</Text>
            <View style={styles.clock}>
              <TextInput accessibilityLabel="Hours" selectTextOnFocus keyboardType="number-pad" maxLength={2}
                style={styles.input} value={hours} onChangeText={(text) => { setHours(text); setError(''); }} />
              <Text style={styles.heading}>:</Text>
              <TextInput accessibilityLabel="Minutes" selectTextOnFocus keyboardType="number-pad" maxLength={2}
                style={styles.input} value={minutes} onChangeText={(text) => { setMinutes(text); setError(''); }} onSubmitEditing={apply} />
            </View>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <PlanningButton label="Apply" onPress={apply} />
            <FeedbackPressable accessibilityRole="button" style={styles.link} onPress={() => onChange()}>
              <Text style={styles.label}>Leave now</Text>
            </FeedbackPressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#10151a70', justifyContent: 'flex-end', alignItems: 'center' },
  panel: { width: '100%', maxWidth: 490, maxHeight: '100%', backgroundColor: colors.surface, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
  body: { padding: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: typography.title,
  label: typography.body,
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  choice: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { flexBasis: '22%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radii.sm, backgroundColor: colors.bgNeutral },
  date: { fontSize: 13, fontWeight: '600', color: colors.ink },
  active: { backgroundColor: colors.darkElevated },
  light: { color: colors.white },
  hint: { textAlign: 'center', color: colors.inkMuted },
  clock: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', justifyContent: 'center', gap: 10 },
  input: { width: 84, minHeight: 58, textAlign: 'center', fontSize: 30, fontWeight: '700', borderRadius: radii.md, color: colors.ink, backgroundColor: colors.surfaceMuted },
  error: { color: '#9d2739', textAlign: 'center' },
});
