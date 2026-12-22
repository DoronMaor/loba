import type { MapStop } from './open-free-map-config';

type Properties = { stationId: string; sprite: string; iconScale: number };
type Stations = GeoJSON.FeatureCollection<GeoJSON.Point, Properties>;
export const STATION_CLUSTER_MAX_ZOOM = 10;
const empty: readonly MapStop[] = [];

function valid(stop: MapStop) {
  const p = stop.coordinates;
  return Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])
    && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
}

/** One bounded entry per mounted map, not a global cache of riders' locations. */
export function createStationPartition() {
  let data: Stations = {type:'FeatureCollection', features:[]};
  let picked: GeoJSON.Feature<GeoJSON.Point, Properties> | undefined;
  return (stops: readonly MapStop[] = empty, selected?: string) => {
    let chosen:MapStop | undefined;
    const markers: MapStop[] = [];
    const stations: MapStop[] = [];
    for (const stop of stops) {
      if (!valid(stop)) continue;
      // Journey/boarding/endpoints/vehicles never disappear inside a cluster.
      if (stop.guidance || stop.busLine) markers.push(stop);
      else if (stop.id === selected) chosen=stop;
      else stations.push(stop);
    }
    // React Native MapLibre serializes its whole source on a prop update. Even
    // freshly allocated API rows or a moving vehicle must not invalidate it.
    if (data.features.length !== stations.length || stations.some((s,i) => {
      const f = data.features[i];
      return f.properties.stationId !== s.id || f.properties.sprite !== 'loba-sign-' + (s.stationMode ?? 'bus')
        || f.properties.iconScale !== (s.stationMode ? 1 : 0.75)
        || f.geometry.coordinates[0] !== s.coordinates[0] || f.geometry.coordinates[1] !== s.coordinates[1];
    })) {
      data = {type:'FeatureCollection', features:stations.map(s => ({
        type:'Feature', geometry:{type:'Point', coordinates:[...s.coordinates]},
        properties:{stationId:s.id, sprite:'loba-sign-' + (s.stationMode ?? 'bus'), iconScale:s.stationMode ? 1 : 0.75},
      }))};
    }
    if (!chosen) picked=undefined;
    else {
      const {id,stationMode,coordinates}=chosen;
      const sprite='loba-sign-'+(stationMode??'bus'), iconScale=(stationMode ? 1 : 0.75)*1.15;
      if (!picked || picked.properties.stationId!==id || picked.properties.sprite!==sprite || picked.properties.iconScale!==iconScale ||
          picked.geometry.coordinates[0]!==coordinates[0] || picked.geometry.coordinates[1]!==coordinates[1]) {
        picked={type:'Feature',geometry:{type:'Point',coordinates:[...coordinates]},properties:{stationId:id,sprite,iconScale}};
      }
    }
    return {data, markers, selected:picked};
  };
}

export function stationHit(feature?: GeoJSON.Feature) {
  if (!feature || feature.geometry.type !== 'Point') return;
  if (feature.properties?.cluster === true && typeof feature.properties.cluster_id === 'number') {
    const [lng,lat] = feature.geometry.coordinates;
    return {kind:'cluster' as const, id:feature.properties.cluster_id, center:[lng,lat] as [number,number]};
  }
  if (typeof feature.properties?.stationId === 'string') return {kind:'station' as const,id:feature.properties.stationId};
}
