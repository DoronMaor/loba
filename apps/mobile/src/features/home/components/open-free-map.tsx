import { useMapSuspended } from '../hooks/use-map-suspended';
import type { MapPoint } from '../lib/location-motion';
import { useMapCameraMotion, type CameraMove } from '../hooks/use-map-camera-motion';
import { mapStopLabel } from '../lib/open-free-map-config';
import { MapOrientationButton, useMapOrientation } from './map-orientation-button';
import { homeMapDefaults, lineStationFadeStops } from '../lib/home-map-tuning';
import { NativeStationSymbols, useStationScreenReader } from './native-station-symbols';
import { createStationPartition } from '../lib/station-source';
import { markerStyles } from '../lib/marker-styles';
import { atlasCopy as t } from '@/i18n/interface-locale';
import { colors } from '@/theme/index';
import { Component, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CameraRef, MapRef, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import { StyleSheet, TurboModuleRegistry, View, type NativeSyntheticEvent } from 'react-native';
import { getNativeThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from '../lib/open-free-map-config';
import { OpenFreeMapStatus } from './open-free-map-status';
import { useDeviceHeading } from '../hooks/use-device-heading';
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

function facesAwayFromNorth(bearing: number) {
  return Math.abs(bearing % 360) > 2 && Math.abs(bearing % 360) < 358;
}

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
  return <GeoJSONSource id="itinerary" tolerance={0.125} data={route.sources.itinerary.data as GeoJSON.FeatureCollection}>
    {route.layers.map(layer => layer.type === 'line' && layer.source === 'itinerary' ? <Layer key={layer.id} {...layer}/> : null)}
  </GeoJSONSource>;
});

// Native style layers and bitmap annotations share MapLibre's camera projection.
// RN Marker views are only semantic targets for TalkBack/VoiceOver, never artwork.
const ReaderTargets = memo(function ReaderTargets({library, stops, selected, onSelect, onExpandGroup, location}: {
  library: MapLibre; stops?: OpenFreeMapProps['stops']; selected?:string;
  onSelect?: (id:string)=>void; onExpandGroup?: (point:MapPoint)=>void; location?:MapPoint;
}) {
  const {Marker}=library;
  return <>{stops?.filter(s => s.coordinates?.length === 2 && s.coordinates.every(Number.isFinite)).map(stop => {
    const action = stop.clusterCount && onExpandGroup ? () => onExpandGroup(stop.coordinates) : onSelect && (stop.selectable || (!stop.busLine && !stop.guidance)) ? () => onSelect(stop.id) : undefined;
    return <Marker key={stop.id} lngLat={stop.coordinates} onPress={action}>
      <View accessible accessibilityRole={action ? 'button' : 'image'} accessibilityLabel={stop.clusterCount ? t(`${stop.clusterCount} stops. Zoom in`, `${stop.clusterCount} תחנות. התקרבות`) : mapStopLabel(stop)}
        accessibilityState={action ? {selected:selected===stop.id}:undefined} onAccessibilityTap={action}
        style={{width:48,height:48}} />
    </Marker>;
  })}
    {location && <Marker lngLat={location}><View accessible accessibilityRole="image" accessibilityLabel="Your current location" style={{width:48,height:48}}/></Marker>}
  </>;
});

const guidanceImages = {
  'loba-walk': require('../../../../assets/map/guidance-walk.png'),
  'loba-swap': require('../../../../assets/map/guidance-swap.png'),
  'loba-car': require('../../../../assets/map/guidance-car.png'),
  'loba-pin': require('../../../../assets/map/guidance-pin.png'),
  'loba-bus': require('../../../../assets/map/guidance-bus.png'),
  'loba-train': require('../../../../assets/map/guidance-train.png'),
  'loba-lightRail': require('../../../../assets/map/guidance-lightRail.png'),
  'loba-check': require('../../../../assets/map/guidance-check.png'),
  'loba-home': require('../../../../assets/map/guidance-home.png'),
  'loba-work': require('../../../../assets/map/guidance-work.png'),
  'loba-flag': require('../../../../assets/map/guidance-flag.png'),
};
// One renderer-owned feature collection. Do not create native ViewAnnotations:
// Android's annotation plugin otherwise lives for the whole retained map lifetime.
const GuidanceBadges = memo(function GuidanceBadges({library,stops,onSelect,onTapHandled}: {
  library:MapLibre; stops:NonNullable<OpenFreeMapProps['stops']>;
  onSelect?: (id: string) => void; onTapHandled?: () => void;
}) {
  const {GeoJSONSource,Layer,Images}=library;
  const data = useMemo(():GeoJSON.FeatureCollection<GeoJSON.Point> => ({
    type:'FeatureCollection',
    features:markerStyles(stops).map(({stop,diameter,iconSize,line}) => ({
      type:'Feature', geometry:{type:'Point',coordinates:stop.coordinates},
      properties:{stopId:stop.selectable ? stop.id : '', color:stop.guidance?.color ?? colors.bus, dot:stop.guidance?.icon==='dot',
        radius:stop.guidance?.icon==='dot'?2.5:stop.busLine?15:(diameter-4)/2,
        icon:stop.guidance && stop.guidance.icon!=='dot'?'loba-'+stop.guidance.icon:'',
        iconScale:iconSize/64, line:stop.busLine || line || '', alongside:!!line && !stop.busLine},
    }))
  }),[stops]);
  if (!data.features.length) return null;
  const press = onSelect && data.features.some(feature => feature.properties?.stopId)
    ? (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
        const stopId = event.nativeEvent.features.find(feature => typeof feature.properties?.stopId === 'string' && feature.properties.stopId)?.properties?.stopId;
        if (typeof stopId !== 'string') return;
        event.stopPropagation();
        onTapHandled?.();
        onSelect(stopId);
      }
    : undefined;
  return <>
    <Images images={guidanceImages}/>
    <GeoJSONSource id="loba-guidance" data={data} onPress={press} hitbox={press ? {top:22,right:22,bottom:22,left:22} : undefined}>
      <Layer id="loba-guidance-disc" type="circle" paint={{'circle-radius':['get','radius'],
        'circle-color':['case',['==',['get','dot'],true],colors.surface,['get','color']],
        'circle-stroke-width':2,'circle-stroke-color':['case',['==',['get','dot'],true],['get','color'],colors.surface],
        'circle-pitch-scale':'viewport'}}/>
      <Layer id="loba-guidance-glyph" type="symbol" filter={['!=',['get','icon'],'']} layout={{
        'icon-image':['get','icon'],'icon-size':['get','iconScale'],'icon-allow-overlap':true,'icon-ignore-placement':true,
      }}/>
      <Layer id="loba-guidance-number" type="symbol" filter={['!=',['get','line'],'']} layout={{
        'text-field':['get','line'],'text-size':12,'text-font':['Noto Sans Regular'],
        'text-anchor':['case',['==',['get','alongside'],true],'left','center'],
        'text-offset':['case',['==',['get','alongside'],true],['literal',[1.55,0]],['literal',[0,0]]],
        'text-allow-overlap':false,
      }} paint={{'text-color':colors.surface,'text-halo-color':['get','color'],'text-halo-width':2}}/>
    </GeoJSONSource>
  </>;
});

const headingImages = {'loba-heading': require('../../../../assets/map/location-heading.png')};
const LocationMarker = memo(function LocationMarker({library,coordinates,showHeading}: {
  library:MapLibre; coordinates:MapPoint; showHeading:boolean;
}) {
  const heading=useDeviceHeading(showHeading);
  const {GeoJSONSource,Layer,Images}=library;
  // MapLibre parses/reindexes a GeoJSON source when data is set. Send one small
  // source update per accepted measurement, never a worklet update per frame.
  // Camera movement still projects the geographic point natively on every frame.
  const [lng,lat]=coordinates;
  const data=useMemo(() => JSON.stringify({type:'Point',coordinates:[lng,lat]}),[lng,lat]);
  return <>
    <Images images={headingImages}/>
    <GeoJSONSource id="loba-current-location" data={data}>
      <Layer id="loba-location-halo" type="circle" paint={{'circle-radius':21,'circle-color':colors.locationHalo,'circle-pitch-scale':'viewport'}}/>
      <Layer id="loba-location-shadow" type="circle" paint={{'circle-radius':12,'circle-color':colors.shadowStrong,'circle-blur':0.4,'circle-translate':[0,2],'circle-translate-anchor':'viewport','circle-pitch-scale':'viewport'}}/>
      <Layer id="loba-location-dot" type="circle" paint={{'circle-radius':8,'circle-color':colors.brandGreen,'circle-stroke-width':3,'circle-stroke-color':colors.surface,'circle-pitch-scale':'viewport'}}/>
      {heading !== undefined && <Layer id="loba-location-heading" type="symbol" layout={{'icon-image':'loba-heading','icon-rotate':heading,'icon-rotation-alignment':'map','icon-pitch-alignment':'viewport','icon-allow-overlap':true,'icon-ignore-placement':true}}/>}
    </GeoJSONSource>
  </>;
});

function NativeMap({
  onRetry, library,
  interactive = true,
  attribution = true,
  center = openFreeMapCenter,
  zoom = openFreeMapZoom,
  route,
  stops,
  selectedStopId,
  anchor,
  onSelectStop,
  individualStationSigns,
  stationFade,
  userLocation,
  paused = false,
  fullScreenSurface = false,
  contentInset,
  showHeading = false,
  onPress,
  cameraMode,
  animateCamera,
  recenterKey,
  onExplore, onPickerCenter, onViewportSettled, onMapRotated, northResetKey,
}: OpenFreeMapProps & { library: MapLibre; onRetry: () => void }) {
  const { Map, Camera } = library;
  const { clusterTapZoomStep } = homeMapDefaults;
  const [status, setStatus] = useState('Loading map…');
  const [failed, setFailed] = useState(false);
  const [mapStyle, setMapStyle] = useState<string>();
  const backgrounded = useMapSuspended(false);
  const suspended = paused || backgrounded;
  const initialView = useRef({center,zoom}).current;
  const liveZoom = useRef(zoom);
  const canSelectStation = useCallback((id: string) => {
    if (!onViewportSettled && stationFade === undefined) return true;
    const stop = stops?.find(entry => entry.id === id);
    if (stationFade && id !== selectedStopId) return liveZoom.current > lineStationFadeStops(stationFade).dotStart;
    if (!onViewportSettled) return true;
    if (!stop || stop.guidance || stop.busLine) return true;
    const {trainFadeOutZoom, lightRailFadeOutZoom, busFadeOutZoom} = homeMapDefaults;
    const threshold = stop.stationMode === 'train' ? trainFadeOutZoom
      : stop.stationMode === 'lightRail' ? lightRailFadeOutZoom : busFadeOutZoom;
    return liveZoom.current > threshold;
  }, [onViewportSettled, selectedStopId, stationFade, stops]);
  const camera = useRef<CameraRef>(null);
  const map = useRef<MapRef>(null);
  const lastReportedRotation = useRef<boolean | undefined>(undefined);
  const reportBearing = useCallback((bearing: number) => {
    const rotated = facesAwayFromNorth(bearing);
    if (rotated === lastReportedRotation.current) return;
    lastReportedRotation.current = rotated;
    onMapRotated?.(rotated);
  }, [onMapRotated]);
  const viewportRevision = useRef(0);
  const readViewport = useRef<(() => void) | undefined>(undefined);
  const [waitingForViewport, setWaitingForViewport] = useState(false);
  useEffect(() => {
    if ((!onViewportSettled && !onMapRotated) || status || suspended || failed) return;
    const revision = ++viewportRevision.current;
    let pending = false;
    function read() {
      const view = map.current;
      if (!view || pending || viewportRevision.current !== revision) return;
      pending = true;
      void view.getViewState().then(({bounds, zoom, center, bearing}) => {
        if (viewportRevision.current !== revision) return;
        const [west, south, east, north] = bounds;
        if (onViewportSettled && (!bounds.every(Number.isFinite) || !(west < east && south < north) || !Number.isFinite(zoom))) return;
        readViewport.current = undefined;
        setWaitingForViewport(false);
        liveZoom.current = zoom;
        onViewportSettled?.(bounds, zoom, center);
        reportBearing(bearing);
      }).catch(() => { /* A later frame can supply the initial viewport. */ }).finally(() => { pending = false; });
    }
    readViewport.current = read;
    setWaitingForViewport(!!onViewportSettled);
    read();
    return () => {
      viewportRevision.current++;
      readViewport.current = undefined;
    };
  }, [onViewportSettled, onMapRotated, reportBearing, status, suspended, failed]);
  const projectAnchor = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    if (!anchor || status || suspended || failed) return;
    const { coordinates, onProject } = anchor;
    let active = true;
    let pending = false;
    let queued = false;
    function project() {
      const view = map.current;
      if (!active || !view) return;
      if (pending) { queued = true; return; }
      pending = true;
      void view.project(coordinates).then(point => {
        if (active) onProject(point);
      }).catch(() => {
        // The native view can be detached while a projection is in flight.
      }).finally(() => {
        pending = false;
        if (queued && active) { queued = false; project(); }
      });
    }
    projectAnchor.current = project;
    project();
    return () => { active = false; projectAnchor.current = undefined; };
  }, [anchor, status, suspended, failed]);
  const pickerReady = useRef(false);
  const pickerPending = useRef(false);
  const pickerPoint = useRef(center);
  useEffect(() => {
    if (suspended) return;
    if (pickerPending.current && pickerReady.current) {
      pickerPending.current = false; onPickerCenter?.(pickerPoint.current);
    }
  }, [suspended, onPickerCenter]);
  useEffect(() => {
    let active = true;
    void getNativeThemedMapStyle().then(style => {
      if (active) setMapStyle(style);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  const reducedMotion = useReducedMotion();
  const appliedNorthReset = useRef(northResetKey);
  useEffect(() => {
    if (status || suspended || failed || appliedNorthReset.current === northResetKey) return;
    appliedNorthReset.current = northResetKey;
    void camera.current?.setStop(reducedMotion === false
      ? {bearing: 0, duration: 200, easing: 'ease'}
      : {bearing: 0, duration: 0}).catch(() => { /* The map may have detached. */ });
  }, [northResetKey, status, suspended, failed, reducedMotion]);
  const reader = useStationScreenReader();
  const partitionStations = useMemo(createStationPartition, []);
  const partition = useMemo(() => partitionStations(stops, selectedStopId), [partitionStations, stops, selectedStopId]);
  const move = useCallback((target: CameraMove, duration: number) => {
    if (duration) camera.current?.easeTo({ ...target, duration });
    else camera.current?.jumpTo(target);
  }, []);
  const exploreLatest = useRef(onExplore);
  exploreLatest.current = onExplore;
  const lastStationTapAt = useRef(0);
  const markStationTap = useCallback(() => {
    lastStationTapAt.current = Date.now();
  }, []);
  const handleMapBackgroundPress = useCallback(() => {
    if (Date.now() - lastStationTapAt.current < 150) return;
    onPress?.();
  }, [onPress]);
  const expandCluster = useCallback((point: [number,number], level:number) => {
    exploreLatest.current?.();
    move({center:point,zoom:level}, reducedMotion === false ? 250 : 0);
  }, [move, reducedMotion]);
  const expandGroup = useCallback((point: MapPoint) => {
    const view = map.current;
    void view?.getZoom().then(level => {
      if (map.current === view && Number.isFinite(level)) {
        const next = level + clusterTapZoomStep;
        expandCluster(point, next);
      }
    }).catch(() => { /* The map may be detached after a tap. */ });
  }, [expandCluster, clusterTapZoomStep]);
  useMapCameraMotion(center, zoom, recenterKey, cameraMode, animateCamera, reducedMotion !== false, !status && !suspended, move);
  useEffect(() => {
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading map…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    return () => clearTimeout(timeout);
  }, []);
  if (failed) return <OpenFreeMapStatus message="Map could not load." onRetry={onRetry} />;

  return (
    <>
      {mapStyle && <Map
        ref={map}
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        contentInset={contentInset}
        pointerEvents={suspended || status ? 'none' : undefined}
        accessibilityElementsHidden={suspended}
        importantForAccessibility={suspended ? 'no-hide-descendants' : 'auto'}
        androidView={fullScreenSurface ? 'surface' : 'texture'}
        attribution={attribution}
        compass={onMapRotated ? false : undefined}
        dragPan={interactive && !suspended}
        touchZoom={interactive && !suspended}
        touchRotate={interactive && !suspended}
        touchPitch={interactive && !suspended}
        onRegionWillChange={event => {
          if (suspended) return;
          onPickerCenter?.();
          if (event.nativeEvent.userInteraction) onExplore?.();
        }}
        onRegionIsChanging={anchor || onMapRotated || onViewportSettled ? event => {
          if (Number.isFinite(event.nativeEvent.zoom)) liveZoom.current = event.nativeEvent.zoom;
          projectAnchor.current?.();
          if (!suspended && onMapRotated) reportBearing(event.nativeEvent.bearing);
        } : undefined}
        onRegionDidChange={event => {
          if (Number.isFinite(event.nativeEvent.zoom)) liveZoom.current = event.nativeEvent.zoom;
          projectAnchor.current?.();
          pickerPoint.current = event.nativeEvent.center;
          if (suspended) { pickerPending.current = true; return; }
          if (pickerReady.current) {
            onPickerCenter?.(pickerPoint.current);
            const {bounds, zoom, center, bearing} = event.nativeEvent;
            const [west, south, east, north] = bounds ?? [];
            if (bounds && bounds.every(Number.isFinite) && west < east && south < north && Number.isFinite(zoom)) {
              viewportRevision.current++;
              readViewport.current = undefined;
              setWaitingForViewport(false);
              onViewportSettled?.(bounds, zoom, center);
            }
            if (onMapRotated) reportBearing(bearing);
          }
        }}
        onLayout={anchor ? () => projectAnchor.current?.() : undefined}
        onDidFinishRenderingFrame={onViewportSettled && waitingForViewport && !suspended ? () => readViewport.current?.() : undefined}
        onDidFinishLoadingMap={() => {
          setStatus(''); pickerReady.current = true;
          if (suspended) pickerPending.current = true; else onPickerCenter?.(pickerPoint.current);
        }}
        onDidFailLoadingMap={() => { pickerReady.current = false; onPickerCenter?.(); reportBearing(0); setFailed(true); }}
        onPress={suspended || !onPress ? undefined : handleMapBackgroundPress}
      >
        <Camera ref={camera} initialViewState={initialView} />
        <ItineraryOverlay library={library} route={route} />
        <NativeStationSymbols library={library} data={partition.data} selected={partition.selected} screenReader={reader}
          grouped={!!onViewportSettled} individualStationSigns={individualStationSigns} stationFade={stationFade} canSelect={canSelectStation}
          onSelect={interactive && !suspended ? onSelectStop : undefined}
          onExpand={interactive && !suspended ? expandCluster : undefined}
          onExpandGroup={interactive && !suspended && onViewportSettled ? expandGroup : undefined} onTapHandled={markStationTap} />
        <GuidanceBadges library={library} stops={partition.markers} onSelect={interactive && !suspended ? onSelectStop : undefined}
          onTapHandled={markStationTap}/>
        {reader && !suspended && <ReaderTargets library={library} stops={stops} selected={selectedStopId} location={userLocation} onExpandGroup={interactive && onViewportSettled ? expandGroup : undefined} onSelect={interactive && onSelectStop ? id => { if (canSelectStation(id)) onSelectStop(id); } : undefined}/>}
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <LocationMarker library={library} coordinates={userLocation} showHeading={showHeading && !backgrounded} />
        )}
      </Map>}
      {status && <OpenFreeMapStatus message={status} onRetry={status.startsWith('Loading') ? undefined : onRetry} />}
    </>
  );
}

export function OpenFreeMap(props: OpenFreeMapProps) {
  const [attempt, setAttempt] = useState(0);
  const orientation = useMapOrientation();
  const mapLibre = loadMapLibre();
  if (!mapLibre) return <OpenFreeMapStatus message="Map unavailable on this device." />;
  const ownsCompass = !props.onMapRotated && props.interactive !== false && !props.paused;
  return <MapBoundary key={attempt} fallback={<OpenFreeMapStatus message="Map could not load." onRetry={() => setAttempt(n => n+1)} />}>
    <NativeMap {...props} onMapRotated={ownsCompass ? orientation.onMapRotated : props.onMapRotated}
      northResetKey={ownsCompass ? orientation.northResetKey : props.northResetKey}
      onRetry={() => setAttempt(n => n+1)} library={mapLibre} />
    {ownsCompass && <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth} style={compassPosition} />}
  </MapBoundary>;
}

const compassPosition = {position: 'absolute', end: 16, bottom: 24} as const;
