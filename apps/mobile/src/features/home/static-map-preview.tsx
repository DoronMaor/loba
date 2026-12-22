import { type ReactNode, memo, useEffect, useMemo, useState } from 'react';
import { AppState, Image, Linking, StyleSheet, View } from 'react-native';
import { atlasCopy } from '@/components/fold-atlas';
import { AppText } from '@/components/app-text';
import { colors } from '@/theme';
import { typeSize } from '@/theme/typography';
import { MapFallback } from './home-map';
import { openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from './open-free-map-config';
import { frameKey, snapshotCache } from './map-snapshot-cache';
import { createMapSnapshot } from './create-map-snapshot';

const images = snapshotCache(createMapSnapshot);
type Props = Pick<OpenFreeMapProps, 'center' | 'zoom' | 'route' | 'stops'> & {active?: boolean; unavailable?: ReactNode};

export const StaticMapPreview = memo(function StaticMapPreview({center = openFreeMapCenter, zoom = openFreeMapZoom, route, stops, active = true, unavailable}: Props) {
  const [size, setSize] = useState({width: 0, height: 0});
  const [lon, lat] = center;
  const frame = useMemo(() => ({center: [lon, lat] as [number,number], zoom, ...size}), [lon, lat, zoom, size]);
  const key = frameKey(frame);
  const [ready, setReady] = useState<{key:string; uri?:string}>();
  const [invalid, setInvalid] = useState<string>();
  const cached = ready?.key === key ? ready.uri : images.peek(key);
  const uri = invalid !== key ? cached : undefined;
  const showUnavailable = !!unavailable && !uri && (ready?.key === key || invalid === key);
  useEffect(() => {
    if (!active || !frame.width || !frame.height) return;
    let live = true;
    // Let the final layout settle before paying for any snapshot.
    const timer = setTimeout(() => {
      void images.get(frame, () => live && AppState.currentState !== 'background').then(uri => live && setReady({key, uri}), () => live && setReady({key}));
    }, 90);
    return () => { live = false; clearTimeout(timer); };
  }, [active, frame, key]);
  return <View testID="static-map-preview" pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.frame]} onLayout={({nativeEvent:{layout}}) => {
    const width = Math.round(layout.width), height = Math.round(layout.height);
    setSize(s => s.width === width && s.height === height ? s : {width,height});
  }}>
    {uri && <Image key={key} accessible={false} fadeDuration={0} resizeMode="stretch" source={{uri}} style={StyleSheet.absoluteFill}
      onError={() => setInvalid(key)} />}
    {showUnavailable ? unavailable : (route || stops?.length) ? <MapFallback transparent center={center} zoom={zoom} route={route} stops={stops} /> : null}
    {!showUnavailable && <View style={styles.caption}>{uri ? <AppText style={styles.credit}>
      <AppText accessibilityRole="link" style={styles.credit} onPress={() => void Linking.openURL('https://openfreemap.org/')}>OpenFreeMap</AppText>{' · '}
      <AppText accessibilityRole="link" style={styles.credit} onPress={() => void Linking.openURL('https://openmaptiles.org/')}>© OpenMapTiles</AppText>{' · '}
      <AppText accessibilityRole="link" style={styles.credit} onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap contributors</AppText>
    </AppText> : <AppText style={styles.credit}>{!active || !size.width || ready?.key !== key ? atlasCopy('Loading map…','המפה בטעינה…') : atlasCopy('Basemap unavailable','מפת הרקע אינה זמינה')}</AppText>}</View>}
  </View>;
});
const styles = StyleSheet.create({
  frame:{backgroundColor:colors.mapBg,overflow:'hidden'},
  caption:{position:'absolute',maxWidth:'98%',start:3,bottom:2,paddingHorizontal:3,borderRadius:3,backgroundColor:colors.surface},
  credit:{fontSize:typeSize.eyebrow,color:colors.inkMuted},
});
