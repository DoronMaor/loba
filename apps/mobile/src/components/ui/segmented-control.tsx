import { StyleSheet } from 'react-native';
import { themedStyles } from '@/theme';
import { AppText } from './app-text';
import { playHaptic } from './selection-feedback';
import { SelectionGroup, SelectionOption } from './selection-option';

type Props<T extends string | number> = {
  options: readonly {value: T; label: string; detail?: string; accessibilityLabel?: string}[];
  value: T;
  onChange: (value: T) => void;
  role: 'radio' | 'tab' | 'button';
  label?: string;
  wrap?: boolean;
  fixedOrder?: boolean;
  size?: 'compact' | 'regular';
};

export function SegmentedControl<T extends string | number>({
  options, value, onChange, role, label, fixedOrder, wrap, size = 'regular',
}: Props<T>) {
  const styles = useStyles();
  return (
    <SelectionGroup value={value} accessibilityLabel={label}
      accessibilityRole={role === 'radio' ? 'radiogroup' : role === 'tab' ? 'tablist' : undefined}
      style={[styles.track, wrap && styles.wrap, fixedOrder && styles.fixedOrder]} highlightStyle={styles.highlight}>
      {options.map(option => (
        <SelectionOption key={option.value} optionKey={option.value} accessibilityRole={role}
          accessibilityLabel={option.accessibilityLabel}
          selected={value === option.value}
          onPress={() => {
            if (option.value !== value) playHaptic('selection');
            onChange(option.value);
          }}
          style={[styles.segment, wrap ? styles.wrapped : styles.equal, styles[size]]}>
          {color => <>
            <AppText variant="body" style={[styles.label, option.detail && styles.caption, {color}]}>{option.label}</AppText>
            {option.detail && <AppText variant="body" style={{color}}>{option.detail}</AppText>}
          </>}
        </SelectionOption>
      ))}
    </SelectionGroup>
  );
}

const useStyles = themedStyles(({ atlas, colors }) => StyleSheet.create({
  track: { flexDirection: 'row', padding: 3, borderRadius: 13, backgroundColor: colors.surfaceMuted },
  fixedOrder: { direction: 'ltr' },
  highlight: { backgroundColor: atlas.action },
  wrap: { flexWrap: 'wrap', gap: 3 },
  wrapped: { flexGrow: 1, minWidth: 44, paddingHorizontal: 4, maxWidth: '100%' },
  equal: { flex: 1 },
  caption: { fontSize: 11, lineHeight: 16 },
  segment: { borderRadius: 10, backgroundColor: 'transparent' },
  compact: { minHeight: 44 },
  regular: { minHeight: 48 },
  label: { fontSize: 15, textAlign: 'center' },
}));
