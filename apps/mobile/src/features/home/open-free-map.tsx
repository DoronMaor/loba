import { useMapRenderBudget } from './use-map-render-budget';
import Reanimated, { cancelAnimation, Easing as MotionEasing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { distanceMeters, fixDuration, type MapPoint } from './location-motion';
import { useMapCameraMotion, type CameraMove } from './use-map-camera-motion';
import { typeSize, typeWeight } from '@/theme/typography';
import { mapStopLabel } from './open-free-map-config';
import { NativeStationSymbols, useStationScreenReader } from './native-station-symbols';
import { createStationPartition } from './station-source';
import { layoutMarkers } from './marker-layout';
import { colors } from '@/theme';
import { Icon } from '@/components/icon';
import { Component, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import { StyleSheet, TurboModuleRegistry, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { getNativeThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from './open-free-map-config';
import { OpenFreeMapStatus } from './open-free-map-status';
import { useDeviceHeading } from './use-device-heading';
import { useReducedMotion } from '@/animations/motion-preferences';

class MapBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? this.props.fallback
      : this.props.children;
  }
}

type MapLibre = typeof import('@maplibre/maplibre-react-native');

function loadMapLibre(): MapLibre | undefined {
  try {
    if (!TurboModuleRegistry.get('MLRNMapViewModule') || !TurboModuleRegistry.get('MLRNCameraModule')) return undefined;
    const module = require('@maplibre/maplibre-react-native') as MapLibre | undefined;
    if (module?.Map) return module;
  } catch {
    return undefined;
  }
}

const ItineraryOverlay = memo(function ItineraryOverlay({library, route}: {library: MapLibre; route?: OpenFreeMapProps['route']}) {
  if (!route) return null;
  const {GeoJSONSource,Layer} = library;
  return <GeoJSONSource id="itinerary" data={route.sources.itinerary.data as GeoJSON.FeatureCollection}>
    {route.layers.map(layer => layer.type === 'line' && layer.source === 'itinerary' ? <Layer key={layer.id} {...layer}/> : null)}
  </GeoJSONSource>;
});

// Native style layers and bitmap annotations share MapLibre's camera projection.
// RN Marker views are only semantic targets for TalkBack/VoiceOver, never artwork.
const ReaderTargets = memo(function ReaderTargets({library, stops, selected, onSelect, location}: {
  library: MapLibre; stops?: OpenFreeMapProps['stops']; selected?:string;
  onSelect?: (id:string)=>void; location?:MapPoint;
}) {
  const {Marker}=library;
  return <>{stops?.filter(s => s.coordinates?.length === 2 && s.coordinates.every(Number.isFinite)).map(stop => {
    const action = onSelect && !stop.busLine && !stop.guidance ? () => onSelect(stop.id) : undefined;
    return <Marker key={stop.id} lngLat={stop.coordinates} onPress={action}>
      <View accessible accessibilityRole={action ? 'button' : 'image'} accessibilityLabel={mapStopLabel(stop)}
        accessibilityState={action ? {selected:selected===stop.id}:undefined} onAccessibilityTap={action}
        style={{width:48,height:48}} />
    </Marker>;
  })}
    {location && <Marker lngLat={location}><View accessible accessibilityRole="image" accessibilityLabel="Your current location" style={{width:48,height:48}}/></Marker>}
  </>;
});

const GuidanceBadges = memo(function GuidanceBadges({library,stops,zoom}: {
  library:MapLibre; stops:NonNullable<OpenFreeMapProps['stops']>; zoom:number;
}) {
  const {GeoJSONSource,Layer}=library;
  const {dots,badges} = useMemo(() => {
    const layout = layoutMarkers(stops,zoom);
    const dots:GeoJSON.FeatureCollection<GeoJSON.Point> = {type:'FeatureCollection',features:layout.filter(({stop})=>stop.guidance?.icon==='dot').map(({stop})=>({
      type:'Feature',geometry:{type:'Point',coordinates:stop.coordinates},properties:{color:stop.guidance!.color}
    }))};
    return {dots, badges:layout.filter(({stop})=>stop.guidance?.icon!=='dot')};
  },[stops,zoom]);
  return <>{!!dots.features.length && <GeoJSONSource id="loba-guidance-dots" data={dots}>
    <Layer id="loba-guidance-dot" type="circle" paint={{'circle-radius':2.5,'circle-stroke-width':2,'circle-stroke-color':['get','color'],'circle-color':colors.surface,'circle-pitch-scale':'viewport'}}/>
  </GeoJSONSource>}
    {badges.map(entry=><GuidanceBadge key={entry.stop.id} library={library} entry={entry}/>)}
  </>;
});

// These few custom glyph-and-line-number badges are dynamic (unlike station
// sprites). Android ViewAnnotation snapshots each into a native map symbol.
function GuidanceBadge({library,entry:{stop,diameter,iconSize,line}}:{
  library:MapLibre;entry:ReturnType<typeof layoutMarkers>[number]
}) {
  const {ViewAnnotation} = library;
  const ref = useRef<import('@maplibre/maplibre-react-native').ViewAnnotationRef>(null);
  const {guidance,busLine}=stop;
  useEffect(()=>{ref.current?.refresh();},[guidance?.color,guidance?.icon,busLine,diameter,iconSize,line]);
  return <ViewAnnotation ref={ref} id={'loba-badge-'+stop.id} lngLat={stop.coordinates} anchor="center">
    <View accessible={false} style={[
      {alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:colors.surface},
      guidance && {width:diameter,height:diameter,borderRadius:diameter/2,backgroundColor:guidance.color},
      !!line && {width:undefined,paddingHorizontal:5,flexDirection:'row',gap:4,borderRadius:12},
      !!busLine && {width:36,height:25,borderRadius:8,backgroundColor:colors.bus},
    ]}>
      {guidance ? <><Icon name={guidance.icon} size={iconSize} color={colors.surface}/>
        {!!line && <Text style={{color:colors.surface,fontWeight:typeWeight.extrabold,fontSize:typeSize.eyebrow}}>{line}</Text>}</> :
        <Text style={{color:colors.surface,fontWeight:typeWeight.extrabold,fontSize:typeSize.eyebrow}}>{busLine}</Text>}
    </View>
  </ViewAnnotation>;
}

const headingImages = {'loba-heading':require('../../../assets/map/location-heading.png')};
const LocationMarker = memo(function LocationMarker({ library, coordinates, showHeading, paused, boostMotion }: {
  library: MapLibre;
  coordinates: [number, number];
  showHeading: boolean;
  paused: boolean;
  boostMotion: (duration: number) => void;
}) {
  const heading = useDeviceHeading(showHeading && !paused);
  const reducedMotion = useReducedMotion();
  const {GeoJSONSource, Layer, Images} = library;
  const MovingSource = useMemo(() => Reanimated.createAnimatedComponent(GeoJSONSource), [GeoJSONSource]);
  const first = useRef(coordinates).current;
  const lng = useSharedValue(first[0]), lat = useSharedValue(first[1]);
  const suspended = useRef(false);
  const prev = useRef({ point: first, at: Date.now() });
  useEffect(() => {
    if (paused) { suspended.current = true; cancelAnimation(lng); cancelAnimation(lat); return; }
    const now = Date.now();
    const distance = distanceMeters(prev.current.point, coordinates);
    if (suspended.current) {
      suspended.current = false; prev.current = {point: coordinates, at: now};
      lng.value = coordinates[0]; lat.value = coordinates[1]; return;
    }
    if (distance < 1 && reducedMotion === false) return;
    const duration = fixDuration(distance, now - prev.current.at, reducedMotion !== false);
    const crossDateLine = Math.abs(prev.current.point[0] - coordinates[0]) > 180;
    prev.current = { point: coordinates, at: now };
    if (!crossDateLine) boostMotion(duration);
    const timing = { duration, easing: MotionEasing.linear };
    lng.value = duration && !crossDateLine ? withTiming(coordinates[0], timing) : coordinates[0];
    lat.value = duration && !crossDateLine ? withTiming(coordinates[1], timing) : coordinates[1];
  }, [coordinates, paused, reducedMotion, lng, lat, boostMotion]);
  // Only new measured fixes animate this single point on the UI thread. Camera
  // gestures project it natively; they never enqueue per-frame JS/source updates.
  const initialData = useMemo(() => JSON.stringify({type:'Point',coordinates:first}),[first]);
  const animatedProps = useAnimatedProps(() => ({
    data: JSON.stringify({type:'Point',coordinates:[lng.value,lat.value]})
  }));
  return <>
    <Images images={headingImages}/>
    <MovingSource id="loba-current-location" data={initialData} animatedProps={animatedProps}>
      <Layer id="loba-location-halo" type="circle" paint={{'circle-radius':21,'circle-color':colors.locationHalo,'circle-pitch-scale':'viewport'}}/>
      <Layer id="loba-location-shadow" type="circle" paint={{'circle-radius':12,'circle-color':colors.shadowStrong,'circle-blur':0.4,'circle-translate':[0,2],'circle-translate-anchor':'viewport','circle-pitch-scale':'viewport'}}/>
      <Layer id="loba-location-dot" type="circle" paint={{'circle-radius':8,'circle-color':colors.brandGreen,'circle-stroke-width':3,'circle-stroke-color':colors.surface,'circle-pitch-scale':'viewport'}}/>
      {heading !== undefined && <Layer id="loba-location-heading" type="symbol" layout={{'icon-image':'loba-heading','icon-rotate':heading,'icon-rotation-alignment':'map','icon-pitch-alignment':'viewport','icon-allow-overlap':true,'icon-ignore-placement':true}}/>}
    </MovingSource>
  </>;
});

function NativeMap({
  onRetry, library,
  fallback,
  interactive = true,
  attribution = true,
  center = openFreeMapCenter,
  zoom = openFreeMapZoom,
  route,
  stops,
  selectedStopId,
  onSelectStop,
  userLocation,
  paused = false,
  fullScreenSurface = false,
  showHeading = false,
  onPress,
  cameraMode,
  animateCamera,
  recenterKey,
  onExplore, onPickerCenter,
}: OpenFreeMapProps & { library: MapLibre; onRetry: () => void }) {
  const { Map, Camera } = library;
  const [status, setStatus] = useState('Loading map…');
  const [markerZoom, setMarkerZoom] = useState(zoom);
  const [failed, setFailed] = useState(false);
  const [mapStyle, setMapStyle] = useState<string>();
  const { suspended, fps, boostMotion, regionWillMove, regionSettled } = useMapRenderBudget(paused);
  const camera = useRef<CameraRef>(null);
  const pickerReady = useRef(false);
  const pickerPending = useRef(false);
  const coveredZoom = useRef<number | undefined>(undefined);
  const pickerPoint = useRef(center);
  const lastMarkerPress = useRef(0);
  useEffect(() => {
    if (suspended) return;
    if (coveredZoom.current !== undefined) {
      setMarkerZoom(coveredZoom.current);
      coveredZoom.current = undefined;
    }
    if (pickerPending.current && pickerReady.current) {
      pickerPending.current = false; onPickerCenter?.(pickerPoint.current);
    }
  }, [suspended, onPickerCenter]);
  const handleStopSelect = useCallback((id: string) => {
    lastMarkerPress.current = Date.now();
    onSelectStop?.(id);
  }, [onSelectStop]);
  useEffect(() => {
    let active = true;
    void getNativeThemedMapStyle().then((style) => {
      if (active) setMapStyle(style);
    });
    return () => { active = false; };
  }, []);
  const reducedMotion = useReducedMotion();
  const reader = useStationScreenReader();
  const partitionStations = useMemo(createStationPartition, []);
  const partition = useMemo(() => partitionStations(stops, selectedStopId), [partitionStations, stops, selectedStopId]);
  const move = useCallback((target: CameraMove, duration: number) => {
    if (duration) { boostMotion(duration); camera.current?.easeTo({ ...target, duration }); }
    else camera.current?.jumpTo(target);
  }, [boostMotion]);
  const exploreLatest = useRef(onExplore);
  exploreLatest.current = onExplore;
  const expandCluster = useCallback((point: [number,number], level:number) => {
    exploreLatest.current?.();
    move({center:point,zoom:level}, reducedMotion === false ? 250 : 0);
  }, [move, reducedMotion]);
  useMapCameraMotion(center, zoom, recenterKey, cameraMode, animateCamera, reducedMotion !== false, !status && !suspended, move);
  useEffect(() => {
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading map…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    return () => clearTimeout(timeout);
  }, []);
  if (failed) return <>{fallback}<OpenFreeMapStatus message="Map could not load." onRetry={onRetry} /></>;

  return (
    <>
      {mapStyle && <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        pointerEvents={suspended || (status && fallback) ? 'none' : undefined}
        accessibilityElementsHidden={suspended}
        importantForAccessibility={suspended ? 'no-hide-descendants' : 'auto'}
        androidView={fullScreenSurface ? 'surface' : 'texture'}
        preferredFramesPerSecond={fps}
        attribution={attribution}
        dragPan={interactive && !suspended}
        touchZoom={interactive && !suspended}
        touchRotate={interactive && !suspended}
        touchPitch={interactive && !suspended}
        onRegionWillChange={event => {
          if (suspended) return;
          regionWillMove(); onPickerCenter?.();
          if (event.nativeEvent.userInteraction) onExplore?.();
        }}
        onRegionDidChange={event => {
          pickerPoint.current = event.nativeEvent.center;
          if (suspended) { coveredZoom.current = event.nativeEvent.zoom; pickerPending.current = true; return; }
          regionSettled(); setMarkerZoom(event.nativeEvent.zoom);
          if (pickerReady.current) onPickerCenter?.(pickerPoint.current);
        }}
        onDidFinishLoadingMap={() => {
          setStatus(''); pickerReady.current = true;
          if (suspended) pickerPending.current = true; else onPickerCenter?.(pickerPoint.current);
        }}
        onDidFailLoadingMap={() => { pickerReady.current = false; onPickerCenter?.(); setFailed(true); }}
        onPress={() => {
          if (suspended || Date.now() - lastMarkerPress.current < 150) return;
          onPress?.();
        }}
      >
        <Camera ref={camera} initialViewState={{ center, zoom }} />
        <ItineraryOverlay library={library} route={route} />
        <NativeStationSymbols library={library} data={partition.data} selected={partition.selected} screenReader={reader} onSelect={interactive && !suspended && onSelectStop ? handleStopSelect : undefined}
          onExpand={interactive && !suspended ? expandCluster : undefined} />
        <GuidanceBadges library={library} stops={partition.markers} zoom={markerZoom}/>
        {reader && !suspended && <ReaderTargets library={library} stops={stops} selected={selectedStopId} location={userLocation} onSelect={interactive && onSelectStop ? handleStopSelect : undefined}/>}
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <LocationMarker library={library} coordinates={userLocation} showHeading={showHeading} paused={suspended} boostMotion={boostMotion} />
        )}
      </Map>}
      {/* An opaque sibling covers native SurfaceView as well as TextureView
          while loading, without depending on view alpha or replacing the renderer. */}
      {status && fallback && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mapBg }]}>{fallback}</View>}
      {status && !fallback && <OpenFreeMapStatus message={status} onRetry={status.startsWith('Loading') ? undefined : onRetry} />}
    </>
  );
}

export function OpenFreeMap(props: OpenFreeMapProps) {
  const [attempt, setAttempt] = useState(0);
  const mapLibre = loadMapLibre();
  const fallback = props.fallback ?? <OpenFreeMapStatus message="Map unavailable on this device." />;
  if (!mapLibre) return fallback;
  return <MapBoundary key={attempt} fallback={fallback}><NativeMap {...props} onRetry={() => setAttempt(n => n+1)} library={mapLibre} /></MapBoundary>;
}
