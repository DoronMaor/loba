import { useMapSuspended } from '../hooks/use-map-suspended';
import type { MapPoint } from '../lib/location-motion';
import type { StopBounds } from '@/services/api/backend-client';
import { useMapCameraMotion, type CameraMove } from '../hooks/use-map-camera-motion';
import { mapStopLabel } from '../lib/open-free-map-config';
import { MapOrientationButton, useMapOrientation } from './map-orientation-button';
import { homeMapDefaults, lineStationFadeStops } from '../lib/home-map-tuning';
import { NativeStationSymbols, useStationScreenReader } from './native-station-symbols';
import { createStationPartition } from '../lib/station-source';
import { markerStyles } from '../lib/marker-styles';
import { atlasCopy as t } from '@/i18n/interface-locale';
import { AppColorSchemeContext, useTheme } from '@/theme/index';
import { Component, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CameraRef, MapRef, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import { StyleSheet, TurboModuleRegistry, View, type NativeSyntheticEvent } from 'react-native';
import { getNativeThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from '../lib/open-free-map-config';
import { OpenFreeMapStatus } from './open-free-map-status';
import { useDeviceHeading } from '../hooks/use-device-heading';
import { useReducedMotion } from '@/animations/motion-preferences';

const movingViewportInterval = 400;

class MapBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError?.(); }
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

let cachedMapLibre: MapLibre | undefined;
function loadMapLibre(): MapLibre | undefined {
  if (cachedMapLibre) return cachedMapLibre;
  try {
    if (!TurboModuleRegistry.get('MLRNMapViewModule') || !TurboModuleRegistry.get('MLRNCameraModule')) return undefined;
    const module = require('@maplibre/maplibre-react-native') as MapLibre | undefined;
    if (module?.Map) {
      cachedMapLibre = module;
      return module;
    }
  } catch {
    return undefined;
  }
}

const ItineraryOverlay = memo(function ItineraryOverlay({library, route}: {library: MapLibre; route?: OpenFreeMapProps['route']}) {
  const scheme = useContext(AppColorSchemeContext);
  const { colors } = useTheme();
  if (!route) return null;
  const {GeoJSONSource,Layer} = library;
  return <GeoJSONSource id="itinerary" tolerance={0.125} data={route.sources.itinerary.data as GeoJSON.FeatureCollection}>
    {route.layers.map(layer => {
      if (layer.type !== 'line' || layer.source !== 'itinerary') return null;
      if (scheme === 'light') return <Layer key={layer.id} {...layer} />;
      return <Layer key={layer.id} {...layer} paint={{
        ...layer.paint,
        'line-color': layer.id === 'route-outline' ? colors.mapBg
          : layer.id === 'route' ? ['match', ['get', 'kind'],
            'bus', colors.transit.bus, 'train', colors.transit.train, 'lightRail', colors.transit.lightRail, colors.ink]
          : colors.routeMuted,
      }} />;
    })}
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
  'loba-walk-dark': require('../../../../assets/map/guidance-walk-dark.png'),
  'loba-swap': require('../../../../assets/map/guidance-swap.png'),
  'loba-car': require('../../../../assets/map/guidance-car.png'),
  'loba-pin': require('../../../../assets/map/guidance-pin.png'),
  'loba-bus': require('../../../../assets/map/guidance-bus.png'),
  'loba-train': require('../../../../assets/map/guidance-train.png'),
  'loba-lightRail': require('../../../../assets/map/guidance-lightRail.png'),
  'loba-check': require('../../../../assets/map/guidance-check.png'),
  'loba-home': require('../../../../assets/map/guidance-home.png'),
  'loba-work': require('../../../../assets/map/guidance-work.png'),
  'loba-home-dark': require('../../../../assets/map/guidance-home-dark.png'),
  'loba-work-dark': require('../../../../assets/map/guidance-work-dark.png'),
  'loba-flag': require('../../../../assets/map/guidance-flag.png'),
  'loba-flag-dark': require('../../../../assets/map/guidance-flag-dark.png'),
};
// One renderer-owned feature collection. Do not create native ViewAnnotations:
// Android's annotation plugin otherwise lives for the whole retained map lifetime.
const GuidanceBadges = memo(function GuidanceBadges({library,stops,onSelect,onTapHandled}: {
  library:MapLibre; stops:NonNullable<OpenFreeMapProps['stops']>;
  onSelect?: (id: string) => void; onTapHandled?: () => void;
}) {
  const scheme = useContext(AppColorSchemeContext);
  const { colors } = useTheme();
  const {GeoJSONSource,Layer,Images}=library;
  const previousData = useRef<GeoJSON.FeatureCollection<GeoJSON.Point> | undefined>(undefined);
  const data = useMemo(():GeoJSON.FeatureCollection<GeoJSON.Point> => {
    const features: GeoJSON.Feature<GeoJSON.Point>[] = markerStyles(stops).map(({stop,diameter,iconSize,line}) => {
      const icon = stop.guidance?.icon;
      const savedPlace = icon === 'home' || icon === 'work';
      const endpoint = (stop.id === 'start' && icon === 'walk') || (stop.id === 'destination' && icon === 'flag');
      const lightBadge = scheme === 'dark' && (savedPlace || endpoint);
      const suffix = lightBadge ? '-dark' : '';
      return {
        type:'Feature', geometry:{type:'Point',coordinates:stop.coordinates},
        properties:{stopId:stop.selectable ? stop.id : '',
          color:savedPlace || lightBadge ? colors.selectionSurface : stop.guidance?.color ?? colors.bus, dot:icon==='dot',
          radius:icon==='dot'?2.5:stop.busLine?15:(diameter-4)/2,
          icon:icon && icon!=='dot' ? 'loba-'+icon+suffix : '',
          iconScale:iconSize/64, line:stop.busLine || line || '', alongside:!!line && !stop.busLine},
      };
    });
    const prev = previousData.current;
    if (prev && prev.features.length === features.length && features.every((f, i) => {
      const pf = prev.features[i];
      const pc = pf.geometry.coordinates;
      const c = f.geometry.coordinates;
      const pp = pf.properties;
      const p = f.properties;
      return pc[0] === c[0] && pc[1] === c[1]
        && pp?.stopId === p?.stopId && pp?.color === p?.color && pp?.dot === p?.dot
        && pp?.radius === p?.radius && pp?.icon === p?.icon && pp?.iconScale === p?.iconScale
        && pp?.line === p?.line && pp?.alongside === p?.alongside;
    })) {
      return prev;
    }
    const next: GeoJSON.FeatureCollection<GeoJSON.Point> = { type: 'FeatureCollection', features };
    previousData.current = next;
    return next;
  },[stops, scheme, colors.bus, colors.selectionSurface]);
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
      }} paint={{'text-color':colors.white,'text-halo-color':['get','color'],'text-halo-width':2}}/>
    </GeoJSONSource>
  </>;
});

const headingImages = {'loba-heading': require('../../../../assets/map/location-heading.png')};
const LocationHeadingLayer = memo(function LocationHeadingLayer({library,showHeading}: {
  library:MapLibre; showHeading:boolean;
}) {
  const heading = useDeviceHeading(showHeading);
  if (heading === undefined) return null;
  const {Layer} = library;
  return <Layer id="loba-location-heading" type="symbol" layout={{'icon-image':'loba-heading','icon-rotate':heading,'icon-rotation-alignment':'map','icon-pitch-alignment':'viewport','icon-allow-overlap':true,'icon-ignore-placement':true}}/>;
});
const LocationMarker = memo(function LocationMarker({library,coordinates,showHeading}: {
  library:MapLibre; coordinates:MapPoint; showHeading:boolean;
}) {
  const { colors } = useTheme();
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
      <LocationHeadingLayer library={library} showHeading={showHeading}/>
    </GeoJSONSource>
  </>;
});

function NativeMap({
  onRetry, library,
  interactive = true,
  attribution = false,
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
  onExplore, onPickerCenter, onViewportChange, onMapReady, onMapRotated, northResetKey,
}: OpenFreeMapProps & { library: MapLibre; onRetry: () => void }) {
  const scheme = useContext(AppColorSchemeContext);
  const { Map, Camera } = library;
  const { clusterTapZoomStep } = homeMapDefaults;
  const [status, setStatus] = useState('Loading map…');
  const [failed, setFailed] = useState(false);
  const [mapStyle, setMapStyle] = useState<string>();
  const mapReadyReported = useRef(false);
  const reportMapReady = useCallback(() => {
    if (mapReadyReported.current) return;
    mapReadyReported.current = true;
    onMapReady?.();
  }, [onMapReady]);
  const backgrounded = useMapSuspended(false);
  const suspended = paused || backgrounded;
  const initialView = useRef({center,zoom}).current;
  const liveZoom = useRef(zoom);
  const canSelectStation = useCallback((id: string) => {
    if (!onViewportChange && stationFade === undefined) return true;
    const stop = stops?.find(entry => entry.id === id);
    if (stationFade && id !== selectedStopId) return liveZoom.current > lineStationFadeStops(stationFade).dotStart;
    if (!onViewportChange) return true;
    if (!stop || stop.guidance || stop.busLine) return true;
    const {trainFadeOutZoom, lightRailFadeOutZoom, busFadeOutZoom} = homeMapDefaults;
    const threshold = stop.stationMode === 'train' ? trainFadeOutZoom
      : stop.stationMode === 'lightRail' ? lightRailFadeOutZoom : busFadeOutZoom;
    return liveZoom.current > threshold;
  }, [onViewportChange, selectedStopId, stationFade, stops]);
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
  const lastMovingViewport = useRef(-Infinity);
  const movingViewportTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(movingViewportTimer.current), [onViewportChange, suspended, failed]);
  function reportViewport(bounds: StopBounds | undefined, zoom: number, center: MapPoint) {
    if (!onViewportChange || !bounds || !bounds.every(Number.isFinite) || !Number.isFinite(zoom)) return false;
    const [west, south, east, north] = bounds;
    if (!(west < east && south < north)) return false;
    viewportRevision.current++;
    readViewport.current = undefined;
    setWaitingForViewport(false);
    onViewportChange(bounds, zoom, center);
    return true;
  }
  useEffect(() => {
    if ((!onViewportChange && !onMapRotated) || status || suspended || failed) return;
    const revision = ++viewportRevision.current;
    let pending = false;
    function read() {
      const view = map.current;
      if (!view || pending || viewportRevision.current !== revision) return;
      pending = true;
      void view.getViewState().then(({bounds, zoom, center, bearing}) => {
        if (viewportRevision.current !== revision) return;
        const [west, south, east, north] = bounds;
        if (onViewportChange && (!bounds.every(Number.isFinite) || !(west < east && south < north) || !Number.isFinite(zoom))) return;
        readViewport.current = undefined;
        setWaitingForViewport(false);
        liveZoom.current = zoom;
        onViewportChange?.(bounds, zoom, center);
        reportBearing(bearing);
      }).catch(() => { /* A later frame can supply the initial viewport. */ }).finally(() => { pending = false; });
    }
    readViewport.current = read;
    setWaitingForViewport(!!onViewportChange);
    read();
    return () => {
      viewportRevision.current++;
      readViewport.current = undefined;
    };
  }, [onViewportChange, onMapRotated, reportBearing, status, suspended, failed]);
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
    void getNativeThemedMapStyle(scheme).then(style => {
      if (active) setMapStyle(style);
    }).catch(() => {
      if (active) {
        setFailed(true);
        reportMapReady();
      }
    });
    return () => { active = false; };
  }, [reportMapReady, scheme]);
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
    const timeout = setTimeout(() => {
      setStatus((previous) => previous === 'Loading map…'
        ? 'The map is taking longer than expected.'
        : previous);
      reportMapReady();
    }, 10000);
    return () => clearTimeout(timeout);
  }, [reportMapReady]);
  const handleDidFinishLoadingMap = useCallback(() => {
    setStatus(''); pickerReady.current = true;
    if (suspended) pickerPending.current = true; else onPickerCenter?.(pickerPoint.current);
    reportMapReady();
  }, [onPickerCenter, reportMapReady, suspended]);
  const handleDidFailLoadingMap = useCallback(() => {
    pickerReady.current = false; onPickerCenter?.(); reportBearing(0); setFailed(true); reportMapReady();
  }, [onPickerCenter, reportBearing, reportMapReady]);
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
        logo={false}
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
        onRegionIsChanging={anchor || onMapRotated || onViewportChange ? event => {
          const {bounds, zoom, center, bearing, userInteraction} = event.nativeEvent;
          if (Number.isFinite(zoom)) liveZoom.current = zoom;
          projectAnchor.current?.();
          if (suspended) return;
          if (onMapRotated) reportBearing(bearing);
          if (!onViewportChange || !pickerReady.current || failed || !userInteraction) return;
          clearTimeout(movingViewportTimer.current);
          const publish = () => {
            if (reportViewport(bounds, zoom, center)) lastMovingViewport.current = Date.now();
          };
          const remaining = movingViewportInterval - (Date.now() - lastMovingViewport.current);
          if (remaining > 0) movingViewportTimer.current = setTimeout(publish, remaining);
          else publish();
        } : undefined}
        onRegionDidChange={event => {
          clearTimeout(movingViewportTimer.current);
          if (Number.isFinite(event.nativeEvent.zoom)) liveZoom.current = event.nativeEvent.zoom;
          projectAnchor.current?.();
          pickerPoint.current = event.nativeEvent.center;
          if (suspended) { pickerPending.current = true; return; }
          if (pickerReady.current) {
            onPickerCenter?.(pickerPoint.current);
            const {bounds, zoom, center, bearing} = event.nativeEvent;
            reportViewport(bounds, zoom, center);
            if (onMapRotated) reportBearing(bearing);
          }
        }}
        onLayout={anchor ? () => projectAnchor.current?.() : undefined}
        onDidFinishRenderingFrame={onViewportChange && waitingForViewport && !suspended ? () => readViewport.current?.() : undefined}
        onDidFinishLoadingMap={handleDidFinishLoadingMap}
        onDidFailLoadingMap={handleDidFailLoadingMap}
        onPress={suspended || !onPress ? undefined : handleMapBackgroundPress}
      >
        <Camera ref={camera} initialViewState={initialView} />
        <ItineraryOverlay library={library} route={route} />
        <NativeStationSymbols library={library} data={partition.data} selected={partition.selected} screenReader={reader}
          grouped={!!onViewportChange} individualStationSigns={individualStationSigns} stationFade={stationFade} canSelect={canSelectStation}
          onSelect={interactive && !suspended ? onSelectStop : undefined}
          onExpand={interactive && !suspended ? expandCluster : undefined}
          onExpandGroup={interactive && !suspended && onViewportChange ? expandGroup : undefined} onTapHandled={markStationTap} />
        <GuidanceBadges library={library} stops={partition.markers} onSelect={interactive && !suspended ? onSelectStop : undefined}
          onTapHandled={markStationTap}/>
        {reader && !suspended && <ReaderTargets library={library} stops={stops} selected={selectedStopId} location={userLocation} onExpandGroup={interactive && onViewportChange ? expandGroup : undefined} onSelect={interactive && onSelectStop ? id => { if (canSelectStation(id)) onSelectStop(id); } : undefined}/>}
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <LocationMarker library={library} coordinates={userLocation} showHeading={showHeading && !backgrounded} />
        )}
      </Map>}
      {status && status !== 'Loading map…' && <OpenFreeMapStatus message={status} onRetry={onRetry} />}
    </>
  );
}

export function OpenFreeMap(props: OpenFreeMapProps) {
  const [attempt, setAttempt] = useState(0);
  const orientation = useMapOrientation();
  const mapLibre = loadMapLibre();
  const { onMapReady } = props;
  useEffect(() => {
    if (!mapLibre) onMapReady?.();
  }, [mapLibre, onMapReady]);
  if (!mapLibre) return <OpenFreeMapStatus message="Map unavailable on this device." />;
  const ownsCompass = !props.onMapRotated && props.interactive !== false && !props.paused;
  return <MapBoundary key={attempt} onError={onMapReady} fallback={<OpenFreeMapStatus message="Map could not load." onRetry={() => setAttempt(n => n+1)} />}>
    <NativeMap {...props} onMapRotated={ownsCompass ? orientation.onMapRotated : props.onMapRotated}
      northResetKey={ownsCompass ? orientation.northResetKey : props.northResetKey}
      onRetry={() => setAttempt(n => n+1)} library={mapLibre} />
    {ownsCompass && <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth} style={compassPosition} />}
  </MapBoundary>;
}

const compassPosition = {position: 'absolute', end: 16, bottom: 24} as const;
