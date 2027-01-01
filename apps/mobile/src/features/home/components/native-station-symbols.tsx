import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '@/animations/motion-preferences';
import { AccessibilityInfo, type NativeSyntheticEvent } from 'react-native';
import type { GeoJSONSourceRef, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import type { CircleLayerSpecification, SymbolLayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import { useTheme } from '@/theme/index';
import { homeMapDefaults, homeStationLayerOrder, lineStationFadeStops, type LineStationFade, type HomeMapTuning } from '../lib/home-map-tuning';
import { STATION_CLUSTER_MAX_ZOOM, stationHit, type Stations } from '../lib/station-source';

type Library = typeof import('@maplibre/maplibre-react-native');
export const stationImages = {
  'loba-sign-bus': require('../../../../assets/map/station-bus.png'),
  'loba-sign-train': require('../../../../assets/map/station-train.png'),
  'loba-sign-lightRail': require('../../../../assets/map/station-lightRail.png'),
};
const hitbox = {top:24,right:24,bottom:24,left:24};
const emptySelection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
type IconSize = NonNullable<SymbolLayerSpecification['layout']>['icon-size'];
const stationSize: IconSize = ['*', 0.8, ['get','iconScale']];
const homeStationSize = (tuning: HomeMapTuning): IconSize => ['interpolate', ['linear'], ['zoom'],
  11, ['*', ['get','iconScale'], ['match', ['get','sprite'], 'loba-sign-train', tuning.trainScaleAtTrainZoom, 'loba-sign-lightRail', tuning.lightRailScale, tuning.stationScale]],
  12.5, ['*', ['get','iconScale'], ['match', ['get','sprite'], 'loba-sign-train', tuning.trainScaleAtRailZoom, 'loba-sign-lightRail', tuning.lightRailScale, tuning.stationScale]],
  14.5, ['*', ['get','iconScale'], ['match', ['get','sprite'],
    'loba-sign-train', tuning.closeTrainScale, 'loba-sign-lightRail', tuning.closeLightRailScale, tuning.stationScale]],
];

type IconOpacity = NonNullable<SymbolLayerSpecification['paint']>['icon-opacity'];
type FadeExpression = ['match', ['get', 'stationId'], string[], number, number];
function stationZoomOpacity(alpha: number | FadeExpression): IconOpacity {
  return [
  'interpolate', ['linear'], ['zoom'],
  homeMapDefaults.trainFadeOutZoom, 0,
  homeMapDefaults.trainZoom, ['match', ['get', 'sprite'], 'loba-sign-train', alpha, 0],
  homeMapDefaults.lightRailFadeOutZoom, ['match', ['get', 'sprite'], 'loba-sign-train', alpha, 0],
  homeMapDefaults.lightRailZoom, ['match', ['get', 'sprite'], 'loba-sign-bus', 0, alpha],
  homeMapDefaults.busFadeOutZoom, ['match', ['get', 'sprite'], 'loba-sign-bus', 0, alpha],
  homeMapDefaults.busZoom, alpha,
  ];
}
const homeStationOpacity = stationZoomOpacity(1);

function useStationArrivalOpacity(data: Stations, grouped: boolean, animate: boolean) {
  const seen = useRef(new Set<string>());
  const [opacity, setOpacity] = useState(homeStationOpacity);
  useLayoutEffect(() => {
    // Remember IDs across viewport and filter changes without keeping offscreen features.
    const added: string[] = [];
    if (grouped) {
      for (const {properties: {stationId, groupCount}} of data.features) {
        if (groupCount || seen.current.has(stationId)) continue;
        seen.current.add(stationId);
        added.push(stationId);
      }
    }
    if (!animate || !added.length) {
      setOpacity(homeStationOpacity);
      return;
    }
    // Update paint only. Existing signs keep their zoom opacity and the source stays attached.
    const start = Date.now();
    function update() {
      const progress = Math.min(1, (Date.now() - start) / 180);
      if (progress >= 1) {
        clearInterval(timer);
        setOpacity(homeStationOpacity);
      } else {
        setOpacity(stationZoomOpacity(['match', ['get', 'stationId'], added, progress, 1]));
      }
    }
    const timer = setInterval(update, 30);
    update();
    return () => clearInterval(timer);
  }, [data, grouped, animate]);
  return opacity;
}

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

export const NativeStationSymbols = memo(function NativeStationSymbols({ library, data, selected, screenReader=false, grouped=false, individualStationSigns=false, stationFade, onSelect, canSelect, onExpand, onExpandGroup, onTapHandled }: {
  library: Library; data: Stations; selected?:GeoJSON.Feature<GeoJSON.Point>; screenReader?:boolean; onSelect?: (id:string)=>void;
  grouped?: boolean;
  individualStationSigns?: boolean;
  stationFade?: LineStationFade;
  canSelect?: (id: string) => boolean;
  onExpandGroup?: (center:[number,number]) => void;
  onExpand?: (center:[number,number],zoom:number)=>void;
  onTapHandled?: () => void;
}) {
  const { colors } = useTheme();
  const {Images, Layer, GeoJSONSource} = library;
  const tuning = homeMapDefaults;
  const useIndividualSigns = grouped || individualStationSigns;
  const iconSize = useMemo(() => useIndividualSigns ? homeStationSize(tuning) : stationSize, [useIndividualSigns, tuning]);
  const fade = stationFade && lineStationFadeStops(stationFade);
  const reducedMotion = useReducedMotion();
  const arrivalOpacity = useStationArrivalOpacity(data, grouped, reducedMotion === false);
  const stationOpacity: IconOpacity = grouped ? arrivalOpacity
    : fade ? ['interpolate', ['linear'], ['zoom'], fade.signStart, 0, fade.signFull, 1] : undefined;
  const dotsOpacity: NonNullable<CircleLayerSpecification['paint']>['circle-opacity'] = fade
    ? ['interpolate', ['linear'], ['zoom'], fade.dotStart, 0, fade.dotFull, 1, fade.signStart, 1, fade.signFull, 0]
    : undefined;
  const source = useRef<GeoJSONSourceRef>(null);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; },[onExpand,data]);
  const selectedCollection = useMemo<GeoJSON.FeatureCollection>(
    () => (selected ? { type: 'FeatureCollection', features: [selected] } : emptySelection),
    [selected],
  );
  if (!grouped && !data.features.length && !selected) return null;
  function press(e: NativeSyntheticEvent<PressEventWithFeatures>) {
    const hit = stationHit(e.nativeEvent.features[0]);
    if (!hit || (hit.kind === 'station' && canSelect && !canSelect(hit.id))) return;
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
    <Images images={stationImages}/>
    {(grouped || !!data.features.length) && <GeoJSONSource key="loba-stations" id="loba-stations" ref={source} data={data} cluster={!useIndividualSigns && !screenReader} clusterRadius={40}
      clusterMaxZoom={STATION_CLUSTER_MAX_ZOOM} onPress={onSelect || onExpand || onExpandGroup ? press : undefined} hitbox={hitbox}>
      {dotsOpacity !== undefined && <Layer key="loba-line-station-dots" id="loba-line-station-dots" type="circle"
        filter={['has', 'sprite']}
        paint={{'circle-radius':4.5, 'circle-color':colors.white, 'circle-stroke-width':1.5,
          'circle-stroke-color':colors.inkMuted, 'circle-opacity':dotsOpacity, 'circle-stroke-opacity':dotsOpacity}}/>}
      <Layer key="loba-station-signs" id="loba-station-signs" type="symbol" filter={['!', ['any',['has','point_count'],['has','groupCount']]]}
        paint={stationOpacity === undefined ? undefined : {'icon-opacity': stationOpacity}}
        layout={{
          ...(useIndividualSigns ? {'symbol-sort-key': ['match', ['get', 'sprite'],
            'loba-sign-train', homeStationLayerOrder.train, 'loba-sign-lightRail', homeStationLayerOrder.lightRail,
            homeStationLayerOrder.bus]} : {}),
          'icon-image':['get','sprite'],'icon-size':iconSize,'icon-allow-overlap':true,'icon-ignore-placement':true,
        }}/>
      <Layer key="loba-station-clusters" id="loba-station-clusters" type="circle" filter={['any',['has','point_count'],['has','groupCount']]}
        paint={{'circle-radius':grouped ? tuning.mergeBadgeRadius : 15,'circle-color':['match',['get','sprite'],
          'loba-sign-bus',colors.bus, 'loba-sign-train',colors.train, 'loba-sign-lightRail',colors.rail, colors.dark],
          'circle-stroke-width':2,'circle-stroke-color':colors.surface}}/>
      <Layer key="loba-station-counts" id="loba-station-counts" type="symbol" filter={['any',['has','point_count'],['has','groupCount']]}
        layout={{'text-field':['to-string',['coalesce',['get','groupCount'],['get','point_count']]],'text-font':['Noto Sans Regular'],'text-size':grouped ? tuning.mergeCountSize : 13,'text-allow-overlap':true,'text-ignore-placement':true}}
        paint={{'text-color':colors.white}}/>
    </GeoJSONSource>}
    {(onSelect || selected) && <GeoJSONSource key="loba-selected-station" id="loba-selected-station" data={selectedCollection} hitbox={hitbox} onPress={onSelect ? press : undefined}>
      <Layer key="loba-selected-station-halo" id="loba-selected-station-halo" type="circle"
        paint={{'circle-radius':22,'circle-opacity':grouped ? homeStationOpacity : 1,
          'circle-stroke-opacity':grouped ? homeStationOpacity : 1,'circle-color':colors.locationHalo,'circle-stroke-width':2,'circle-stroke-color':colors.brandGreen,'circle-pitch-scale':'viewport'}}/>
      <Layer key="loba-selected-station-sign" id="loba-selected-station-sign" type="symbol"
        paint={grouped ? {'icon-opacity': homeStationOpacity} : undefined}
        layout={{'icon-image':['get','sprite'],'icon-size':iconSize,'icon-allow-overlap':true,'icon-ignore-placement':true}}/>
    </GeoJSONSource>}
  </>;
});
