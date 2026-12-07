import { useEffect, useMemo, useRef, useState } from 'react';
import { Marker, Polyline, Popup, Tooltip, useMap } from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import LeafletMap from './LeafletMap';
import { placeIcon } from './markers';
import { PickHandler, PickedMarker } from './picking';
import { hasPosition } from '../../utils/constants';

// Places (and connections) on a real map. Display only: no routing.
const EDGE_STYLE = {
  TRAIN: { color: '#2b2a26', weight: 4 },
  CYCLE: { color: '#244b3c', weight: 3, dashArray: '9 7' },
  WALK: { color: '#75866a', weight: 3, dashArray: '1 8' },
  BLOCKED: { color: '#b3261e', weight: 4, dashArray: '10 8' },
};

function ShowSelected({ selected, markers }) {
  const map = useMap();
  useEffect(() => {
    if (!selected) return;
    if (!map.getBounds().contains([selected.lat, selected.lng])) map.panTo([selected.lat, selected.lng]);
    markers.current.get(selected.id)?.openPopup();
  }, [selected?.id, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function NetworkMap({ locations, edges = [], selectedId = null, onSelect, onPick, picked, size }) {
  const { t } = useTranslation();
  const markers = useRef(new Map());
  const placed = useMemo(() => locations.filter(hasPosition), [locations]);
  const byId = useMemo(() => new Map(placed.map((l) => [l.id, l])), [placed]);
  const points = useMemo(() => placed.map((l) => [l.lat, l.lng]), [placed]);
  // while places are being added, keep the view still after the first fit
  const [initialPoints] = useState(points);

  return (
    <LeafletMap fitPoints={onPick ? initialPoints : points} size={size} label={t('map.network')}>
      {onPick && <PickHandler onPick={onPick} />}
      <ShowSelected selected={byId.get(selectedId)} markers={markers} />

      {edges.map((edge) => {
        const a = byId.get(edge.from_id);
        const b = byId.get(edge.to_id);
        if (!a || !b) return null;
        const label = `${edge.time_min} ${t('common.min')} · ${t(`status.${edge.mode}`)}${edge.blocked ? ` · ${t('status.BLOCKED')}` : ''}`;
        return (
          <Polyline
            key={`${edge.id}-${edge.mode}-${edge.blocked}`}
            positions={[[a.lat, a.lng], [b.lat, b.lng]]}
            pathOptions={{ ...(EDGE_STYLE[edge.blocked ? 'BLOCKED' : edge.mode] ?? EDGE_STYLE.WALK), opacity: 0.9 }}
            bubblingMouseEvents={false}
          >
            <Tooltip sticky>{label}</Tooltip>
            <Popup>
              <strong>
                {a.name} – {b.name}
              </strong>
              <br />
              {label}
            </Popup>
          </Polyline>
        );
      })}

      {placed.map((location) => (
        <Marker
          key={location.id}
          position={[location.lat, location.lng]}
          icon={placeIcon(location.type, { selected: location.id === selectedId })}
          title={location.name}
          ref={(marker) => {
            if (marker) markers.current.set(location.id, marker);
            else markers.current.delete(location.id);
          }}
          eventHandlers={onSelect ? { click: () => onSelect(location.id) } : undefined}
        >
          <Popup>
            <strong>{location.name}</strong>
            <br />
            {t(`status.${location.type}`)}
          </Popup>
        </Marker>
      ))}

      {onPick && <PickedMarker position={picked} onPick={onPick} />}
    </LeafletMap>
  );
}
