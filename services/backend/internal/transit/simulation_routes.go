package transit

import "context"

// SimulationRoutes picks catalog records by mode and geography, independently
// of any placeholder number in the simulation template.
func (s *Store) SimulationRoutes(ctx context.Context, from, to SearchPoint, mode string) ([]Route, error) {
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return nil, err
	}
	rows, err := s.pool.Query(ctx, `
 WITH nearby AS (
  SELECT route_id,route_short_name,boarding_points,coalesce(destination_name,'') dest,coalesce(destination_city,'') city,
    boarding_points <-> ST_SetSRID(ST_MakePoint($3,$4),4326)::geography AS access_distance
  FROM routes
  WHERE dataset_version_id=$1 AND mode=$2 AND boarding_points IS NOT NULL
  ORDER BY access_distance LIMIT 40
 )
 SELECT route_id,route_short_name,dest,city FROM nearby
 ORDER BY access_distance + (boarding_points <-> ST_SetSRID(ST_MakePoint($5,$6),4326)::geography), route_id
 LIMIT 6`, ds.ID, mode, from.Lon, from.Lat, to.Lon, to.Lat)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var routes []Route
	for rows.Next() {
		var route Route
		if err := rows.Scan(&route.ID, &route.ShortName, &route.DestinationName, &route.DestinationCity); err != nil {
			return nil, err
		}
		routes = append(routes, route)
	}
	return routes, rows.Err()
}
