import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { typeWeight } from '@/theme/typography';
import { themedStyles } from '@/theme/index';

export function MapAttribution({ prefix, style }: {
  prefix?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View pointerEvents="box-none" style={[styles.attribution, style]}>
      {prefix ? <Text style={styles.credit}>{prefix}</Text> : null}
      <Text
        style={styles.credit}
        accessibilityRole="link"
        onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}
      >
        © OpenStreetMap
      </Text>
      <Text
        style={styles.credit}
        accessibilityRole="link"
        onPress={() => void Linking.openURL('https://openmaptiles.org/')}
      >
        © OpenMapTiles
      </Text>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  attribution: {
    flexShrink: 1,
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: colors.glassSurface,
    opacity: 0.78,
  },
  credit: {
    color: colors.ink,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: typeWeight.medium,
  },
}));
