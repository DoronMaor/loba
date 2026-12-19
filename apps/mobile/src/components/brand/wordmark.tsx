import { colors } from '@/theme';
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const artwork = require('../../../assets/branding/android-icon-foreground.png');

export function Wordmark({ size = 29, onReady }: { size?: number; onReady?: () => void }) {
  const canvas = size * 5;
  const width = size * 3;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="loba" style={[styles.wordmark, { width, height: size }]}>
      <Image
        accessible={false}
        source={artwork}
        contentFit="contain"
        onDisplay={onReady}
        onError={onReady}
        style={{ position: 'absolute', width: canvas, height: canvas, left: (width - canvas) / 2, top: (size - canvas) / 2 }}
      />
    </View>
  );
}

export function BrandBadge({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View accessible accessibilityLabel="loba" style={[styles.badge, style]}>
      <Wordmark />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 116, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  wordmark: { overflow: 'hidden' },
});
