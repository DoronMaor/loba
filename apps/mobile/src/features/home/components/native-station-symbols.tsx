import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, type NativeSyntheticEvent } from 'react-native';
import type { GeoJSONSourceRef, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import {colors} from '@/theme/index';
import { STATION_CLUSTER_MAX_ZOOM, stationHit } from '../lib/station-source';

type Library = typeof import('@maplibre/maplibre-react-native');
const images = {
  'loba-sign-bus': require('../../../../assets/map/station-bus.png'),
  'loba-sign-train': require('../../../../assets/map/station-train.png'),
  'loba-sign-lightRail': require('../../../../assets/map/station-lightRail.png'),
};
const hitbox = {top:24,right:24,bottom:24,left:24};
const emptySelection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

// Symbols don't expose per-feature accessibility nodes. While a screen reader
// is enabled, add transparent named, actionable station targets; visuals stay in map space.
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

export const NativeStationSymbols = memo(function NativeStationSymbols({ library, data, selected, screenReader=false, grouped=false, animateGroups=false, onSelect, onExpand, onExpandGroup, onTapHandled }: {
  library: Library; data: GeoJSON.FeatureCollection; selected?:GeoJSON.Feature<GeoJSON.Point>; screenReader?:boolean; onSelect?: (id:string)=>void;
  grouped?: boolean; animateGroups?: boolean;
  onExpandGroup?: (center:[number,number]) => void;
  onExpand?: (center:[number,number],zoom:number)=>void;
  onTapHandled?: () => void;
}) {
  const {Images, Layer, GeoJSONSource} = library;
  const source = useRef<GeoJSONSourceRef>(null);
  const generation = useRef(0);
  const [visibleData, setVisibleData] = useState<GeoJSON.FeatureCollection>();
  useEffect(() => {
    if (!animateGroups) return;
    const frame = setTimeout(() => setVisibleData(data), 32);
    return () => clearTimeout(frame);
  }, [animateGroups,data]);
  const opacity = !animateGroups || visibleData === data ? 1 : 0;
  const fade = {duration: opacity ? 160 : 0, delay: 0};
  useEffect(() => () => { generation.current++; },[onExpand,data]);
  const selectedCollection = useMemo<GeoJSON.FeatureCollection>(
    () => (selected ? { type: 'FeatureCollection', features: [selected] } : emptySelection),
    [selected],
  );
  if (!data.features.length && !selected) return null;
  function press(e: NativeSyntheticEvent<PressEventWithFeatures>) {
    const hit = stationHit(e.nativeEvent.features[0]);
    if (!hit) return;
    e.stopPropagation();
    onTapHandled?.();
    const request = ++generation.current;
    if (hit.kind === 'station') { onSelect?.(hit.id); return; }
    if (hit.kind === 'group') { onExpandGroup?.(hit.center); return; }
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
    {!!data.features.length && <GeoJSONSource id="loba-stations" ref={source} data={data} cluster={!grouped && !screenReader} clusterRadius={40}
      clusterMaxZoom={STATION_CLUSTER_MAX_ZOOM} onPress={onSelect || onExpand || onExpandGroup ? press : undefined} hitbox={hitbox}>
      <Layer id="loba-station-signs" type="symbol" filter={['!', ['any',['has','point_count'],['has','groupCount']]]}
        layout={{'icon-image':['get','sprite'],'icon-size':['*',0.8,['get','iconScale']],'icon-allow-overlap':true,'icon-ignore-placement':true}}
        paint={{'icon-opacity':opacity,'icon-opacity-transition':fade}}/>
      <Layer id="loba-station-clusters" type="circle" filter={['any',['has','point_count'],['has','groupCount']]}
        paint={{'circle-opacity':opacity,'circle-stroke-opacity':opacity,'circle-opacity-transition':fade,'circle-stroke-opacity-transition':fade,
          'circle-radius':15,'circle-color':colors.dark,'circle-stroke-width':2,'circle-stroke-color':colors.surface}}/>
      <Layer id="loba-station-counts" type="symbol" filter={['any',['has','point_count'],['has','groupCount']]}
        layout={{'text-field':['to-string',['coalesce',['get','groupCount'],['get','point_count']]],'text-font':['Noto Sans Regular'],'text-size':13,'text-allow-overlap':true,'text-ignore-placement':true}}
        paint={{'text-color':colors.surface,'text-opacity':opacity,'text-opacity-transition':fade}}/>
    </GeoJSONSource>}
    {(onSelect || selected) && <GeoJSONSource id="loba-selected-station" data={selectedCollection} hitbox={hitbox} onPress={onSelect ? press : undefined}>
      <Layer id="loba-selected-station-halo" type="circle"
        paint={{'circle-radius':22,'circle-color':colors.locationHalo,'circle-stroke-width':2,'circle-stroke-color':colors.brandGreen,'circle-pitch-scale':'viewport'}}/>
      <Layer id="loba-selected-station-sign" type="symbol"
        layout={{'icon-image':['get','sprite'],'icon-size':['*',0.8,['get','iconScale']],'icon-allow-overlap':true,'icon-ignore-placement':true}}/>
    </GeoJSONSource>}
  </>;
});
