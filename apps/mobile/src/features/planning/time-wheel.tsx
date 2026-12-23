import WheelPicker from '@quidone/react-native-wheel-picker';
import { useState } from 'react';
import { View } from 'react-native';
import { colors } from '@/theme';
import { typeSize, typeWeight } from '@/theme/typography';
import { timeOptions, wheelRowHeight, wrapRow, type WheelProps } from './wheel-geometry';

const options = { Hours: timeOptions(24), Minutes: timeOptions(60) };

export function TimeWheel({ label, value, onChange, rowHeight = wheelRowHeight }: WheelProps) {
  const count = label === 'Hours' ? 24 : 60;
  const [cycle, setCycle] = useState(0);
  function select(row: number) {
    if (row < 0 || row >= count) setCycle(n => n + 1);
    onChange(wrapRow(row, count));
  }
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: count - 1, now: value, text: String(value).padStart(2, '0') }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'increment') select(value + 1);
        if (actionName === 'decrement') select(value - 1);
      }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <WheelPicker key={cycle} testID={label + '-picker'} data={options[label]} value={value}
          width={86} itemHeight={rowHeight} visibleItemCount={3} renderOverlay={null}
          enableScrollByTapOnItem onValueChanged={({ item }) => select(item.value)}
          itemTextStyle={{ color: colors.ink, fontSize: typeSize.displayMedium, fontWeight: typeWeight.bold,
            fontVariant: ['tabular-nums'] }} />
      </View>
    </View>
  );
}
