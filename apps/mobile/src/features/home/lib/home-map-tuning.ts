import type { TransportMode } from '@/services/transit/transport-mode';
import { homeLightRailDetailZoom, homeStopDetailZoom, homeTrainDetailZoom } from './open-free-map-config';

export const homeMapDefaults = {
  trainZoom: homeTrainDetailZoom,
  lightRailZoom: homeLightRailDetailZoom,
  busZoom: homeStopDetailZoom,
  busFadeOutZoom: homeStopDetailZoom - 0.5,
  trainFadeOutZoom: homeTrainDetailZoom - 1,
  lightRailFadeOutZoom: homeLightRailDetailZoom - 0.5,
  mergeBadgeRadius: 15,
  mergeCountSize: 13,
  trainScaleAtTrainZoom: 1.04,
  trainScaleAtRailZoom: 0.99,
  lightRailScale: 0.95,
  stationScale: 0.88,
  closeTrainScale: 0.99,
  closeLightRailScale: 0.94,
  clusterTapZoomStep: 2,
  preciseLocationZoom: 15,
  approximateLocationZoom: 11,
};
export type HomeMapTuning = typeof homeMapDefaults;

const preloadZoomLevels = 2;
export const homeStationPrefetchZoom = {
  train: Math.max(0, homeMapDefaults.trainFadeOutZoom - preloadZoomLevels),
  lightRail: Math.max(0, homeMapDefaults.lightRailFadeOutZoom - preloadZoomLevels),
  bus: homeMapDefaults.busFadeOutZoom,
};

export type LineStationFade = {fitZoom: number; mode: TransportMode};

const lineSignFadeStart = {train: 11.5, lightRail: 12.5, bus: homeMapDefaults.busZoom};

export function lineStationFadeStops({fitZoom, mode}: LineStationFade) {
  const signStart = lineSignFadeStart[mode];
  const dotFull = Math.min(fitZoom, signStart - 0.5);
  return {dotStart: dotFull - 1, dotFull, signStart, signFull: signStart + 0.5};
}

export const homeStationLayerOrder = {bus: 0, lightRail: 1, train: 2};
