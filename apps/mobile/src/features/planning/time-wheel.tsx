import { atlasCopy as t } from '@/components/fold-atlas';
import { typeSize, typeWeight } from '@/theme/typography';
import { memo, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { colors } from '@/theme';
import { wheelRowHeight, wrapRow, type WheelProps } from './wheel-geometry';

// The browser handles touch and trackpad momentum. Only mount a small window of rows.
const overscan = 6;
const webScroll = { overscrollBehavior: 'contain', overflowAnchor: 'none' } as ViewStyle;

export const TimeWheel = memo(function TimeWheel({ label, value, onChange, rowHeight = wheelRowHeight }: WheelProps) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const initialized = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const count = label === 'Hours' ? 24 : 60;
  const middle = 100 * count;
  const rows = 201 * count;
  const [center, setCenter] = useState(middle + value);
  const current = useRef(center);

  function move(row: number) {
    clearTimeout(timer.current);
    const next = wrapRow(row, count);
    const anchor = row < count || row >= rows - count ? middle + next : row;
    current.current = anchor;
    setCenter(anchor);
    ref.current?.scrollTo({ y: anchor * rowHeight, animated: false });
    if (next !== value) onChange(next);
  }

  function update(y: number) {
    const row = Math.round(y / rowHeight);
    if (row !== current.current) {
      current.current = row;
      setCenter(row);
      onChange(wrapRow(row, count));
    }
    clearTimeout(timer.current);
    if (Math.abs(y - row * rowHeight) > 0.5 || row < count || row >= rows - count) {
      timer.current = setTimeout(() => move(row), 100);
    }
  }

  const keyboard = {
    tabIndex: 0 as const,
    onKeyDown(event: { key?: string; nativeEvent?: { key: string }; preventDefault: () => void }) {
      const key = event.nativeEvent?.key ?? event.key;
      const next = key === 'ArrowUp' ? current.current - 1 : key === 'ArrowDown' ? current.current + 1
        : key === 'Home' ? middle : key === 'End' ? middle + count - 1 : undefined;
      if (next === undefined) return;
      event.preventDefault();
      move(next);
    },
  };

  return (
    <ScrollView
      ref={ref}
      {...keyboard}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label==='Hours' ? t('Hours','שעות') : t('Minutes','דקות')}
      accessibilityValue={{ min: 0, max: count - 1, now: value, text: String(value).padStart(2, '0') }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => move(current.current + (nativeEvent.actionName === 'increment' ? 1 : -1))}
      style={[styles.wheel, {height:rowHeight * 3}, webScroll]}
      contentContainerStyle={{ height: (rows + 2) * rowHeight }}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onContentSizeChange={() => {
        if (initialized.current) return;
        initialized.current = true;
        ref.current?.scrollTo({ y: current.current * rowHeight, animated: false });
      }}
      onScroll={({ nativeEvent }) => update(nativeEvent.contentOffset.y)}
    >
      {Array.from({ length: overscan * 2 + 1 }, (_, i) => {
        const row = center + i - overscan;
        if (row < 0 || row >= rows) return null;
        return (
          <Text key={row} accessible={false} onPress={() => move(row)}
            style={[styles.row, { top: (row + 1) * rowHeight,height:rowHeight,lineHeight:rowHeight }, row === center && styles.selected]}>
            {String(wrapRow(row, count)).padStart(2, '0')}
          </Text>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  wheel: { width: 86, height: wheelRowHeight * 3, flexGrow: 0, flexShrink: 0 },
  row: { position: 'absolute', width: '100%', height: wheelRowHeight, lineHeight: wheelRowHeight,
    textAlign: 'center', fontSize: typeSize.heading, color: colors.inkSubtle, fontVariant: ['tabular-nums'] },
  selected: { fontSize: typeSize.displayMedium, fontWeight: typeWeight.bold, color: colors.ink },
});
