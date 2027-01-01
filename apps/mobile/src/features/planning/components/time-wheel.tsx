import WheelPicker from '@quidone/react-native-wheel-picker';
import { useState } from 'react';
import { View } from 'react-native';
import { adjustmentDelta, wheelAccessibility, wheelCount } from '../lib/wheel-accessibility';
import { useTheme } from '@/theme/index';
import { typeSize, typeWeight } from '@/theme/typography';
import { timeOptions, wheelRowHeight, wrapRow, type WheelProps } from '../lib/wheel-geometry';

const options = { Hours: timeOptions(24), Minutes: timeOptions(60) };

export function TimeWheel({ label, value, onChange, rowHeight = wheelRowHeight }: WheelProps) {
  const { colors } = useTheme();
  const count = wheelCount(label);
  const [cycle, setCycle] = useState(0);
  function select(row: number) {
    if (row < 0 || row >= count) setCycle(n => n + 1);
    onChange(wrapRow(row, count));
  }
  return (
    <View {...wheelAccessibility(label, value)}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        const delta = adjustmentDelta(actionName);
        if (delta) select(value + delta);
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
