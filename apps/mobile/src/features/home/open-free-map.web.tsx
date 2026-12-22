import { useReducedMotion } from '@/animations/motion-preferences';
import { LocationTrack } from './location-motion';
import { useMapCameraMotion, type CameraMove } from './use-map-camera-motion';
import { faceFor, hasHebrew, typeSize, typeWeight } from '@/theme/typography';
import { StationSign } from '@/components/station-sign';
import { createPortal } from 'react-dom';
import { layoutMarkers } from './marker-layout';
import { colors } from '@/theme';
import { iconPaint, iconPaths } from '@/components/icon';
import { useCallback, useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getThemedMapStyle, mapStopLabel, openFreeMapCenter, openFreeMapZoom, type MapStop, type OpenFreeMapProps } from './open-free-map-config';
import { OpenFreeMapStatus } from './open-free-map-status';

export function OpenFreeMap({
  fallback,
  interactive = true,
  attribution = true,
  center = openFreeMapCenter,
  zoom = openFreeMapZoom,
  route,
  stops,
  selectedStopId,
  onSelectStop,
  paused = false,
  userLocation,
  onPress,
  cameraMode,
  animateCamera,
  recenterKey,
  onExplore, onPickerCenter,
}: OpenFreeMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('maplibre-gl').Map | undefined>(undefined);
  const markerLibRef = useRef<typeof import('maplibre-gl').Marker | undefined>(undefined);
  const stopMarkersRef = useRef(new Map<string, import('maplibre-gl').Marker>());
  const userMarkerRef = useRef<import('maplibre-gl').Marker | undefined>(undefined);
  const exploreRef = useRef(onExplore);
  exploreRef.current = onExplore;
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;
  const interactiveStops = !!onSelectStop;
  const onSelectStopRef = useRef(onSelectStop);
  onSelectStopRef.current = onSelectStop;
  const picker = useRef(onPickerCenter); picker.current = onPickerCenter;
  const camera = useRef({ center, zoom });
  const [stationHosts, setStationHosts] = useState<{ id: string; mode: NonNullable<MapStop['stationMode']>; element: HTMLElement }[]>([]);
  const [markerZoom, setMarkerZoom] = useState(zoom);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('Loading map…');
  const reducedMotion = useReducedMotion();
  const track = useRef<LocationTrack | undefined>(undefined);
  const move = useCallback((target: CameraMove, duration: number) => {
    if (duration) mapRef.current?.easeTo({ ...target, duration });
    else mapRef.current?.jumpTo(target);
  }, []);
  useEffect(() => { camera.current = { center, zoom }; }, [center, zoom]);
  useEffect(() => { if (paused) mapRef.current?.stop(); }, [paused]);
  useMapCameraMotion(center, zoom, recenterKey, cameraMode, animateCamera, reducedMotion !== false, !status && !paused, move);
  useEffect(() => {
    const map = mapRef.current;
    const Marker = markerLibRef.current;
    if (!map || !Marker || status) return;
    const markers = stopMarkersRef.current;
    const nextStationHosts: typeof stationHosts = [];
    for (const { stop, diameter, iconSize, line } of layoutMarkers(stops, markerZoom)) {
      const passive = stop.guidance || stop.busLine || !interactiveStops;
      const el = document.createElement(passive ? 'div' : 'button');
      if (el instanceof HTMLButtonElement) el.type = 'button';
      el.setAttribute('aria-label', mapStopLabel(stop));
      if (passive) el.setAttribute('role', 'img');
      Object.assign(el.style, {
        width: stop.guidance ? 'auto' : stop.busLine ? '36px' : '28px',
        height: '28px',
        borderRadius: '14px',
        border: `2px solid ${colors.surface}`,
        backgroundColor: stop.guidance?.color ?? colors.bus,
        color: colors.surface,
        fontSize: `${typeSize.hint}px`,
        ...faceFor(hasHebrew(line ?? stop.busLine ?? ''), typeWeight.bold),
        cursor: passive ? 'default' : 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 2px 6px ${colors.shadowStrong}`,
        padding: stop.guidance ? '0 10px' : '0', whiteSpace: 'nowrap',
      });
      if (stop.guidance) {
        const vehicle = !!line;
        el.title = stop.name;
        Object.assign(el.style, {
          boxSizing: 'border-box', width: vehicle ? 'auto' : `${diameter}px`, height: `${diameter}px`,
          borderWidth: '2px', fontSize: `${typeSize.eyebrow}px`, borderRadius: vehicle ? '12px' : '50%', padding: vehicle ? '0 5px' : '0', gap: '4px',
        });
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 32 32');
        svg.setAttribute('width', String(iconSize));
        svg.setAttribute('height', String(iconSize));
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', iconPaths[stop.guidance.icon]);
        const paint = iconPaint(stop.guidance.icon, colors.surface);
        path.setAttribute('fill', paint.fill);
        path.setAttribute('stroke', paint.stroke);
        path.setAttribute('stroke-width', '2.1');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        svg.append(path);
        if (stop.guidance.icon === 'dot') {
          Object.assign(el.style, { backgroundColor: colors.surface, border: '2px solid ' + stop.guidance.color });
        } else el.append(svg);
        if (vehicle) el.append(line);
      } else if (stop.stationMode) {
        el.dataset.stationSign = 'true';
        Object.assign(el.style, {
          width: '44px', height: '44px', backgroundColor: 'transparent',
          border: 'none', borderRadius: '9px', boxShadow: 'none',
        });
        nextStationHosts.push({ id: stop.id, mode: stop.stationMode, element: el });
      } else el.textContent = stop.busLine ?? 'B';
      if (!passive) el.onclick = (e) => {
        e.stopPropagation();
        onSelectStopRef.current?.(stop.id);
      };
      markers.set(stop.id, new Marker({ element: el }).setLngLat(stop.coordinates).addTo(map));
    }
    setStationHosts(nextStationHosts);
    return () => {
      markers.forEach((marker) => marker.remove());
      markers.clear();
    };
  }, [stops, status, markerZoom, interactiveStops]);

  useEffect(() => {
    if (status) return;
    for (const [id, marker] of stopMarkersRef.current) {
      const element = marker.getElement();
      if (!(element instanceof HTMLButtonElement)) continue;
      const selected = id === selectedStopId;
      if (element.dataset.stationSign) {
        element.style.boxShadow = selected ? `inset 0 0 0 2px ${colors.ink}` : 'none';
      } else {
        element.style.border = selected ? `3px solid ${colors.ink}` : `2px solid ${colors.surface}`;
        element.style.backgroundColor = selected ? colors.accent : colors.bus;
      }
      element.setAttribute('aria-pressed', String(selected));
    }
  }, [selectedStopId, stops, status, markerZoom]);

  useEffect(() => {
    const map = mapRef.current;
    const Marker = markerLibRef.current;
    if (!map || !Marker || status) return;
    if (paused) { track.current = undefined; return; }
    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = undefined;
      track.current = undefined;
    } else if (userMarkerRef.current) {
      const now = performance.now();
      const motion = track.current ??= new LocationTrack(userLocation, now);
      motion.retarget(userLocation, now, reducedMotion !== false);
      let frame = 0;
      function paint(time: number) {
        userMarkerRef.current?.setLngLat(motion.sample(time));
        if (motion.moving(time)) frame = requestAnimationFrame(paint);
      }
      paint(now);
      return () => cancelAnimationFrame(frame);
    } else {
      track.current = new LocationTrack(userLocation, performance.now());
      const el = document.createElement('div');
      el.setAttribute('aria-label', 'Your current location');
      Object.assign(el.style, {
        width: '22px',
        height: '22px',
        boxSizing: 'border-box',
        borderRadius: '50%',
        border: `3px solid ${colors.white}`,
        backgroundColor: colors.brandGreen,
        boxShadow: `0 2px 5px ${colors.shadowStrong}, 0 0 0 10px ${colors.locationHalo}`,
      });
      userMarkerRef.current = new Marker({ element: el }).setLngLat(userLocation).addTo(map);
    }
  }, [userLocation, paused, status, reducedMotion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || status) return;
    const source = map.getSource<import('maplibre-gl').GeoJSONSource>('itinerary');
    if (!route) {
      if (source) {
        if (map.getLayer('route')) map.removeLayer('route');
        if (map.getLayer('route-outline')) map.removeLayer('route-outline');
        map.removeSource('itinerary');
      }
      return;
    }
    if (source) {
      source.setData(route.sources.itinerary.data);
      return;
    }
    map.addSource('itinerary', route.sources.itinerary);
    for (const layer of route.layers) {
      if (layer.type === 'line' && layer.source === 'itinerary') map.addLayer(layer);
    }
  }, [route, status]);

  useEffect(() => {
    let active = true;
    let loaded = false;
    let map: import('maplibre-gl').Map | undefined;
    const element = container.current;
    if (!element) return;
    setStatus('Loading map…');
    const fail = () => { if (active) setStatus('The map could not load.'); };
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading map…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    void Promise.all([import('maplibre-gl'), getThemedMapStyle()]).then(([{ Map, Marker }, style]) => {
      if (!active) return;
      markerLibRef.current = Marker;
      map = new Map({
        container: element, style, ...camera.current, interactive,
        ...(attribution ? {} : { attributionControl: false as const }),
      });
      mapRef.current = map;
      const publishCenter = () => { if (active && loaded && map) { const p = map.getCenter().wrap(); picker.current?.([p.lng,p.lat]); } };
      map.on('movestart', () => picker.current?.());
      map.on('moveend', publishCenter);
      map.on('movestart', event => { if (event.originalEvent) exploreRef.current?.(); });
      map.on('zoomend', () => { if (active && map) setMarkerZoom(map.getZoom()); });
      map.on('click', () => {
        onPressRef.current?.();
      });
      map.on('error', () => { if (!loaded && !map?.isStyleLoaded()) fail(); });
      map.once('load', () => {
        loaded = true; publishCenter();
        if (active) setStatus('');
      });
    }).catch(fail);
    return () => {
      active = false;
      clearTimeout(timeout);
      userMarkerRef.current?.remove();
      userMarkerRef.current = undefined;
      mapRef.current = undefined;
      map?.remove();
    };
  }, [attribution, interactive, attempt]);
  return (
    <>
      {status && fallback}
      {!status && stationHosts.map(({ id, mode, element }) => createPortal(<StationSign mode={mode} size={32} />, element, id))}
      <div dir="ltr" ref={container} style={{ position: 'absolute', inset: 0, opacity: status && fallback ? 0 : 1, pointerEvents: status && fallback ? 'none' : undefined }} />
      {status && (!fallback || !status.startsWith('Loading')) && <OpenFreeMapStatus message={status} onRetry={status.startsWith('Loading') ? undefined : () => setAttempt(n => n+1)} />}
    </>
  );
}
