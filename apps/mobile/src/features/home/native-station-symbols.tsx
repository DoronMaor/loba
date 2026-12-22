import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type NativeSyntheticEvent } from 'react-native';
import type { GeoJSONSourceRef, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import {colors} from '@/theme';
import { STATION_CLUSTER_MAX_ZOOM, stationHit } from './station-source';

type Library = typeof import('@maplibre/maplibre-react-native');
const images = {
  'loba-sign-bus': require('../../../assets/map/station-bus.png'),
  'loba-sign-train': require('../../../assets/map/station-train.png'),
  'loba-sign-lightRail': require('../../../assets/map/station-lightRail.png'),
};
const hitbox = {top:24,right:24,bottom:24,left:24};

// Symbols don't expose per-feature accessibility nodes. While a screen reader
// is enabled, keep the actual named, actionable station views instead.
export function useStationScreenReader() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true, receivedEvent = false;
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', value => {
      receivedEvent = true; if (live) setEnabled(value);
    });
    void AccessibilityInfo.isScreenReaderEnabled().then(value => {
      if (live && !receivedEvent) setEnabled(value);
    }).catch(() => { if (live && !receivedEvent) setEnabled(true); });
    return () => { live = false; sub.remove(); };
  }, []);
  return enabled;
}

export const NativeStationSymbols = memo(function NativeStationSymbols({ library, data, onSelect, onExpand }: {
  library: Library; data: GeoJSON.FeatureCollection; onSelect?: (id:string)=>void;
  onExpand?: (center:[number,number],zoom:number)=>void;
}) {
  const {Images, Layer, GeoJSONSource} = library;
  const source = useRef<GeoJSONSourceRef>(null);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; },[onExpand,data]);
  if (!data.features.length) return null;
  function press(e: NativeSyntheticEvent<PressEventWithFeatures>) {
    const hit = stationHit(e.nativeEvent.features[0]);
    if (!hit) return;
    e.stopPropagation();
    const request = ++generation.current;
    if (hit.kind === 'station') { onSelect?.(hit.id); return; }
    const sourceAtTap = source.current;
    if (!sourceAtTap || !onExpand) return;
    void sourceAtTap.getClusterExpansionZoom(hit.id).catch(()=>STATION_CLUSTER_MAX_ZOOM+1).then(zoom => {
      if (source.current === sourceAtTap && request === generation.current) {
        onExpand(hit.center, Number.isFinite(zoom) ? zoom : STATION_CLUSTER_MAX_ZOOM+1);
      }
    });
  }
  return <>
    <Images images={images}/>
    <GeoJSONSource id="loba-stations" ref={source} data={data} cluster clusterRadius={40}
      clusterMaxZoom={STATION_CLUSTER_MAX_ZOOM} onPress={onSelect || onExpand ? press : undefined} hitbox={hitbox}>
      <Layer id="loba-station-signs" type="symbol" filter={['!', ['has','point_count']]}
        layout={{'icon-image':['get','sprite'],'icon-size':['get','iconScale'],'icon-allow-overlap':true,'icon-ignore-placement':true}}/>
      <Layer id="loba-station-clusters" type="circle" filter={['has','point_count']}
        paint={{'circle-radius':15,'circle-color':colors.dark,'circle-stroke-width':2,'circle-stroke-color':colors.surface}}/>
      <Layer id="loba-station-counts" type="symbol" filter={['has','point_count']}
        layout={{'text-field':['to-string',['get','point_count_abbreviated']],'text-font':['Noto Sans Regular'],'text-size':13,'text-allow-overlap':true,'text-ignore-placement':true}}
        paint={{'text-color':colors.surface}}/>
    </GeoJSONSource>
  </>;
});
