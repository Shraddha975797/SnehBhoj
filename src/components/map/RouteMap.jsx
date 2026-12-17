import { useMemo } from 'react';
import { Marker, Polyline, Popup, Tooltip } from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import LeafletMap from './LeafletMap';
import MapLegend from './MapLegend';
import { placeIcon, stopIcon } from './markers';
import { useRoadPaths } from './roads';
import { collectorColor } from '../../utils/collectors';
import { hasPosition } from '../../utils/constants';
import { formatMinutes, orderLabel } from '../../utils/format';

// Draws routes returned by the backend, in the order it gives. Nothing is calculated here.
function pathOf(route, byId) {
  const ids = route.path_location_ids?.length ? route.path_location_ids : route.stops.map((s) => s.location_id);
  return ids.map((id) => byId.get(id)).filter(Boolean).map((l) => [l.lat, l.lng]);
}

// One leg per pair of consecutive places, with the mode of the connection between them.
function legsOf(route, byId, edges) {
  const ids = (route.path_location_ids?.length ? route.path_location_ids : route.stops.map((s) => s.location_id)).filter((id) => byId.has(id));
  return ids.slice(1).flatMap((id, i) => {
    const previous = ids[i];
    if (previous === id) return [];
    const joins = edges.filter((e) => !e.blocked && ((e.from_id === previous && e.to_id === id) || (e.from_id === id && e.to_id === previous)));
    const mode = joins.sort((a, b) => a.time_min - b.time_min)[0]?.mode ?? 'WALK';
    return [{ from: byId.get(previous), to: byId.get(id), mode }];
  });
}

// The whole route as one line, plus a dashed overlay on its train legs.
function RouteLine({ route, byId, edges, color, weight, opacity }) {
  const { t } = useTranslation();
  const legs = legsOf(route, byId, edges);
  const paths = useRoadPaths(legs);
  if (!legs.length) return null;
  const byRoad = paths.filter((_, i) => legs[i].mode !== 'TRAIN');
  const byTrain = paths.filter((_, i) => legs[i].mode === 'TRAIN');
  const tip = (
    <Tooltip sticky>
      {route.collector_name} · {formatMinutes(route.total_time)}
    </Tooltip>
  );
  return (
    <>
      {byRoad.length > 0 && (
        <Polyline positions={byRoad} pathOptions={{ color, weight, opacity, className: 'route-line' }}>
          {tip}
        </Polyline>
      )}
      {byTrain.length > 0 && (
        <Polyline positions={byTrain} pathOptions={{ color, weight, opacity, dashArray: '10 8', className: 'route-line' }}>
          {tip}
        </Polyline>
      )}
    </>
  );
}

function stopMarkers(route, byId, t) {
  const places = new Map();
  let number = 0;
  route.stops.forEach((stop, index) => {
    const location = byId.get(stop.location_id);
    if (!location) return;
    const isStart = index === 0;
    const isEnd = index === route.stops.length - 1;
    if (!isStart && !isEnd && stop.action === 'VIA') return;
    if (!isStart) number += 1;
    const entry = places.get(location.id) ?? { location, labels: [], visits: [], kind: 'stop' };
    entry.labels.push(isStart ? t('map.start') : isEnd ? t('map.end') : String(number));
    entry.visits.push(stop);
    if (isStart) entry.kind = 'start';
    if (isEnd) entry.kind = 'end';
    places.set(location.id, entry);
  });
  return [...places.values()];
}

export default function RouteMap({ locations, routes, edges = [], selectedId, size = 'tall' }) {
  const { t } = useTranslation();
  const placed = useMemo(() => locations.filter(hasPosition), [locations]);
  const byId = useMemo(() => new Map(placed.map((l) => [l.id, l])), [placed]);
  const selected = routes.find((r) => r.collector_id === selectedId) ?? null;
  const shown = selected ? [selected] : routes;
  const onRoute = new Set(shown.flatMap((route) => route.stops.map((s) => s.location_id)));
  const missing = routes.some((r) => r.stops.some((s) => !byId.has(s.location_id)));
  const ordered = [...routes].sort((a, b) => Number(a === selected) - Number(b === selected));

  return (
    <div className="route-map">
      <LeafletMap fitPoints={shown.flatMap((route) => pathOf(route, byId))} size={size} label={t('map.routes')}>
        {placed.map((location) => (
          <Marker key={location.id} position={[location.lat, location.lng]} icon={placeIcon(location.type, { faded: !onRoute.has(location.id) })} title={location.name}>
            <Popup>
              <strong>{location.name}</strong>
            </Popup>
          </Marker>
        ))}
        {ordered.map((route) => {
          const active = !selected || route === selected;
          return (
            <RouteLine
              key={`${route.collector_id}-${active}-${route === selected}`}
              route={route}
              byId={byId}
              edges={edges}
              color={collectorColor(route.collector_id)}
              weight={route === selected ? 6 : 4}
              opacity={active ? 0.9 : 0.25}
            />
          );
        })}
        {selected &&
          stopMarkers(selected, byId, t).map(({ location, labels, visits, kind }) => (
            <Marker
              key={`${selected.collector_id}-${location.id}`}
              position={[location.lat, location.lng]}
              icon={stopIcon(labels.join(' · '), collectorColor(selected.collector_id), kind)}
              zIndexOffset={kind === 'stop' ? 500 : 900}
            >
              <Popup>
                <strong>{location.name}</strong>
                {visits.map((stop) => (
                  <div key={stop.stop_order}>
                    {t(`status.${stop.action}`)}
                    {stop.arrival_min !== undefined && ` · ${formatMinutes(stop.arrival_min)}`}
                    {stop.order_ids.length > 0 && ` · ${stop.order_ids.map(orderLabel).join(', ')}`}
                  </div>
                ))}
              </Popup>
            </Marker>
          ))}
      </LeafletMap>
      {missing && <p className="map-note">{t('map.missing')}</p>}
      <MapLegend routes={routes} />
    </div>
  );
}
