import { FeedbackPressable } from '@/components/feedback-pressable';
import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export function PlanningViewport({ children, neutral = false }: { children: ReactNode; neutral?: boolean }) {
  const { width } = useWindowDimensions();
  return <View style={[styles.viewport, { width: Math.min(width, 480) }, neutral && { backgroundColor: '#f9f9f9' }]}>{children}</View>;
}

export function PreviewMap({ geometry = [] }: { geometry?: { path: string; kind: 'bus' | 'rail' | 'walk' }[] }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice">
      <Rect width={360} height={280} fill="#e3e8de" />
      <Rect x={18} y={65} width={75} height={48} rx={10} fill="#d1e0c8" />
      <Rect x={251} y={192} width={73} height={45} rx={10} fill="#d1e0c8" />
      <Path d="M70 -10L96 290 M288 -20L254 285 M-10 115L370 283 M-10 310L371 99 M173 -10L229 246" stroke="#fff" strokeWidth={12} fill="none" />
      <Circle cx={139} cy={197} r={23} fill="#9dae9c" opacity={0.32} />
      <Circle cx={139} cy={197} r={8} fill="#202020" stroke="#fff" strokeWidth={3} />
      {geometry.map((segment) => <Path key={segment.path} d={segment.path} stroke={segment.kind === 'rail' ? '#ad2847' : segment.kind === 'bus' ? '#3566ae' : '#686f68'} strokeWidth={segment.kind === 'walk' ? 3 : 5} strokeDasharray={segment.kind === 'walk' ? '4 6' : undefined} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
    </Svg>
  );
}

export function PlanningTop({ children, inline = false }: { children: ReactNode; inline?: boolean }) {
  const { top } = useSafeAreaInsets();
  return <View style={[styles.top, { top: inline ? undefined : top + 16 }, inline && styles.inlineTop, inline && { marginTop: top + 3 }]}>{children}</View>;
}

export function PlanningButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.button, disabled && { opacity: 0.45 }]}><Text style={styles.buttonText}>{label}</Text></FeedbackPressable>;
}

const savedPlaceLabels = ['Home', 'Work'] as const;
export type SavedPlaceLabel = (typeof savedPlaceLabels)[number];

export function SavedPlaceShortcuts({ field, selectedId, onSelect }: {
  field: 'origin' | 'destination';
  selectedId?: string;
  onSelect: (label: SavedPlaceLabel) => void;
}) {
  return (
    <View style={styles.savedPlaces}>
      {savedPlaceLabels.map((label) => {
        const selected = selectedId === label.toLowerCase();
        return (
        <FeedbackPressable
          key={label}
          testID={field + '-' + label.toLowerCase()}
          accessibilityRole="button"
          accessibilityLabel={`Set ${field === 'origin' ? 'starting point' : 'destination'} to ${label}`}
          accessibilityState={{ selected }}
          style={[styles.savedChip, selected && styles.savedChipSelected]}
          onPress={() => onSelect(label)}
        >
          <Text style={[styles.savedLabel, selected && styles.savedLabelSelected]}>{label}</Text>
        </FeedbackPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  savedPlaces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  savedChip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#edf0ec', alignItems: 'center', justifyContent: 'center' },
  savedChipSelected: { backgroundColor: '#23312a' },
  savedLabelSelected: { color: '#eef6ee' },
  savedLabel: { color: '#28342c', fontWeight: '700', fontSize: 13 },
  viewport: { flex: 1, alignSelf: 'center', backgroundColor: '#e3e8de' },
  top: { position: 'absolute', zIndex: 1, alignSelf: 'center', width: '92%', flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: '#fff', minHeight: 50, paddingHorizontal: 14, gap: 10 },
  inlineTop: { position: 'relative', minHeight: 46, borderWidth: 1, borderColor: '#e6e9e5', borderRadius: 16 },
  button: { minHeight: 50, borderRadius: 25, backgroundColor: '#202020', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
