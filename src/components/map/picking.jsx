import { Marker, useMap, useMapEvents } from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import { pickIcon } from './markers';

// Choosing a position: click, press Enter (uses the map centre), or drag the marker.
const toPosition = ({ lat, lng }) => ({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });

export function PickHandler({ onPick }) {
  const map = useMap();
  useMapEvents({
    click: (event) => onPick(toPosition(event.latlng)),
    keypress: (event) => {
      if (event.originalEvent.key === 'Enter' && event.originalEvent.target === map.getContainer()) onPick(toPosition(map.getCenter()));
    },
  });
  return null;
}

export function PickedMarker({ position, onPick }) {
  const { t } = useTranslation();
  if (!position) return null;
  return (
    <Marker
      position={[position.lat, position.lng]}
      icon={pickIcon()}
      draggable
      zIndexOffset={1000}
      eventHandlers={{ dragend: (event) => onPick(toPosition(event.target.getLatLng())) }}
      title={t('map.dragHint')}
    />
  );
}
