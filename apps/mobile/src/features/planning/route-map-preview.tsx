import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { PreviewRoute } from '@/api/planning';
import { createRouteMapStyle, routeMapCenter, routeMapZoom } from '@/api/route-map';
import { OpenFreeMap } from '@/features/home/open-free-map';
import { PreviewMap } from './planning-ui';

export function RouteMapPreview({ geometry, pin = false }: { geometry?: PreviewRoute['geometry']; pin?: boolean }) {
  const route = useMemo(() => geometry?.length ? createRouteMapStyle(geometry) : undefined, [geometry]);

  return (
    <>
      <OpenFreeMap
        interactive={false}
        center={routeMapCenter}
        zoom={routeMapZoom}
        route={route}
        fallback={<PreviewMap geometry={geometry} />}
      />
      {pin && (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice">
          <Path d="M180 209C151 176 152 145 180 145C208 145 209 176 180 209Z" fill="#202020" />
          <Circle cx={180} cy={166} r={8} fill="#fff" />
        </Svg>
      )}
    </>
  );
}
