import { useMemo } from 'react';
import { Marker, Polyline, Popup, Tooltip } from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import LeafletMap from './LeafletMap';
import MapLegend from './MapLegend';
import { placeIcon, stopIcon } from './markers';
import { collectorColor } from '../../utils/collectors';
import { hasPosition } from '../../utils/constants';
import { formatMinutes, orderLabel } from '../../utils/format';

// Draws routes returned by the backend, in the order it gives. Nothing is calculated here.
function pathOf(route, byId) {
  const ids = route.path_location_ids?.length ? route.path_location_ids : route.stops.map((s) => s.location_id);
  return ids.map((id) => byId.get(id)).filter(Boolean).map((l) => [l.lat, l.lng]);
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

export default function RouteMap({ locations, routes, selectedId, size = 'tall' }) {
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
          const positions = pathOf(route, byId);
          if (positions.length < 2) return null;
          const active = !selected || route === selected;
          return (
            <Polyline
              key={`${route.collector_id}-${active}-${route === selected}`}
              positions={positions}
              pathOptions={{ color: collectorColor(route.collector_id), weight: route === selected ? 6 : 4, opacity: active ? 0.9 : 0.25, className: 'route-line' }}
            >
              <Tooltip sticky>
                {route.collector_name} · {formatMinutes(route.total_time)}
              </Tooltip>
            </Polyline>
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
