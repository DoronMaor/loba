import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from './open-free-map-config';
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
  userLocation,
  onPress,
  recenterKey,
}: OpenFreeMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('maplibre-gl').Map | undefined>(undefined);
  const markerLibRef = useRef<typeof import('maplibre-gl').Marker | undefined>(undefined);
  const stopMarkersRef = useRef<import('maplibre-gl').Marker[]>([]);
  const userMarkerRef = useRef<import('maplibre-gl').Marker | undefined>(undefined);
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;
  const camera = useRef({ center, zoom });
  const [status, setStatus] = useState('Loading map…');
  useEffect(() => {
    camera.current = { center, zoom };
    mapRef.current?.jumpTo({ ...camera.current, bearing: 0, pitch: 0 });
  }, [center, zoom, recenterKey]);

  useEffect(() => {
    const map = mapRef.current;
    const Marker = markerLibRef.current;
    if (!map || !Marker) return;
    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = (stops ?? []).map((stop) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-label', `Sample stop near ${stop.name}`);
      const isSelected = selectedStopId === stop.id;
      Object.assign(el.style, {
        width: '28px',
        height: '28px',
        borderRadius: '14px',
        border: isSelected ? '3px solid #213329' : '2px solid #ffffff',
        backgroundColor: isSelected ? '#118342' : '#3566ae',
        color: '#ffffff',
        fontSize: '12px',
        fontWeight: '700',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 6px rgba(0,0,0,0.28)',
        padding: '0',
      });
      el.textContent = 'B';
      el.onclick = (e) => {
        e.stopPropagation();
        onSelectStop?.(stop.id);
      };
      return new Marker({ element: el }).setLngLat(stop.coordinates).addTo(map);
    });
    return () => {
      stopMarkersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current = [];
    };
  }, [stops, selectedStopId, onSelectStop, status]);

  useEffect(() => {
    const map = mapRef.current;
    const Marker = markerLibRef.current;
    if (!map || !Marker) return;
    userMarkerRef.current?.remove();
    userMarkerRef.current = undefined;
    if (userLocation) {
      const el = document.createElement('div');
      el.setAttribute('aria-label', 'Your current location');
      Object.assign(el.style, {
        width: '18px',
        height: '18px',
        borderRadius: '9px',
        border: '3px solid #ffffff',
        backgroundColor: '#118342',
        boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
      });
      userMarkerRef.current = new Marker({ element: el }).setLngLat(userLocation).addTo(map);
    }
    return () => {
      userMarkerRef.current?.remove();
      userMarkerRef.current = undefined;
    };
  }, [userLocation, status]);

  useEffect(() => {
    let active = true;
    let map: import('maplibre-gl').Map | undefined;
    const element = container.current;
    if (!element) return;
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
      map.on('click', () => {
        onPressRef.current?.();
      });
      map.on('error', () => { if (!map?.isStyleLoaded()) fail(); });
      map.once('load', () => {
        if (!map || !active) return;
        if (route) {
          map.addSource('itinerary', route.sources.itinerary);
          const layer = route.layers.find((entry) => entry.id === 'route');
          if (layer) map.addLayer(layer);
        }
        setStatus('');
      });
    }).catch(fail);
    return () => { active = false; clearTimeout(timeout); mapRef.current = undefined; map?.remove(); };
  }, [attribution, interactive, route]);
  return (
    <>
      {status && fallback}
      <div ref={container} style={{ position: 'absolute', inset: 0, opacity: status && fallback ? 0 : 1 }} />
      {status && !fallback && <OpenFreeMapStatus message={status} />}
    </>
  );
}
