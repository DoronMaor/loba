import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export function Wordmark({ size = 29, tone = 'light' }: { size?: number; tone?: 'light' | 'dark' }) {
  return (
    <Text accessible={false} style={[styles.wordmark, { fontSize: size }, tone === 'dark' && styles.dark]}>
      loba<Text style={styles.dot}>.</Text>
    </Text>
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
  badge: { width: 116, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#202020' },
  wordmark: { color: '#fff', fontWeight: '900', letterSpacing: -1.65, includeFontPadding: false },
  dark: { color: '#101111' },
  dot: { color: '#63d279' },
});
