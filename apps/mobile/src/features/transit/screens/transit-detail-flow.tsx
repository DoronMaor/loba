import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { TransitDetailContext, type DetailMapProps, type LineDetailParams, type StationDetailParams } from '../hooks/transit-detail-context';
import { HomeMap } from '@/features/home/components/home-map';
import { useTransitSheet } from '../hooks/use-transit-sheet';
import { LineScreen } from './line-screen';
import { StationScreen } from './station-screen';

type Detail = { kind: 'line'; params: LineDetailParams } | { kind: 'station'; params: StationDetailParams };
type Entry = { key: number; detail: Detail; returnFocus?: ReturnType<typeof useTransitSheet>['focus'] };

function SharedDetailMap({mapRef}: {mapRef: Ref<(props: DetailMapProps) => void>}) {
  const [props, setProps] = useState<DetailMapProps>();
  const [ready, setReady] = useState(false);
  useImperativeHandle(mapRef, () => setProps, []);
  const readyCallback = props?.onMapReady;
  useEffect(() => {
    if (ready) readyCallback?.();
  }, [ready, readyCallback]);
  const onReady = useCallback(() => setReady(true), []);
  return <View style={styles.map} pointerEvents="box-none">
    {props && <HomeMap {...props} onMapReady={onReady} />}
  </View>;
}

export function TransitDetailFlow({ initial }: { initial: Detail }) {
  const sheet = useTransitSheet();
  const { focus, setFocus } = sheet;
  const [entries, setEntries] = useState<Entry[]>([{key: 0, detail: initial}]);
  const [leaving, setLeaving] = useState(false);
  const exitFrame = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    if (exitFrame.current !== undefined) cancelAnimationFrame(exitFrame.current);
  }, []);
  const nextKey = useRef(1);
  const mapRef = useRef<(props: DetailMapProps) => void>(null);
  const setMap = useCallback((props: DetailMapProps) => mapRef.current?.(props), []);
  const open = useCallback((detail: Detail) => {
    const key = nextKey.current++;
    setEntries(previous => [...previous, {key, detail, returnFocus: focus}]);
  }, [focus]);
  const back = useCallback(() => {
    const current = entries.at(-1);
    if (current?.returnFocus !== undefined) {
      setFocus(current.returnFocus);
      setEntries(previous => previous.slice(0, -1));
    } else {
      const exit = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/search');
      };
      if (Platform.OS === 'android') {
        if (exitFrame.current !== undefined) return;
        setLeaving(true);
        // Release the detail map before revealing the previous native screen.
        exitFrame.current = requestAnimationFrame(exit);
      } else {
        exit();
      }
    }
  }, [entries, setFocus]);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]));

  return (
    <View style={styles.page}>
      {!leaving && <SharedDetailMap mapRef={mapRef} />}
      {entries.map(({key, detail}, index) => {
        const active = index === entries.length - 1;
        return (
          <TransitDetailContext.Provider key={key} value={{sheet, active, back, setMap,
            openLine: params => open({kind: 'line', params}),
            openStation: params => open({kind: 'station', params}),
          }}>
            <View style={[StyleSheet.absoluteFill, !active && styles.inactive]}
              pointerEvents={active ? 'box-none' : 'none'} accessibilityElementsHidden={!active}
              importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
              {detail.kind === 'line' ? <LineScreen detailParams={detail.params} /> : <StationScreen detailParams={detail.params} />}
            </View>
          </TransitDetailContext.Provider>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  map: { flex: 1, width: '100%', maxWidth: 490, alignSelf: 'center' },
  inactive: { opacity: 0 },
});
