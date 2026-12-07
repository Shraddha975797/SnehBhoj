import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LeafletMap from './LeafletMap';
import { PickHandler, PickedMarker } from './picking';

export default function PositionPicker({ value, onPick }) {
  const { t } = useTranslation();
  const [initial] = useState(() => (value ? [[value.lat, value.lng]] : []));
  return (
    <LeafletMap fitPoints={initial} size="small" label={t('map.pick')}>
      <PickHandler onPick={onPick} />
      <PickedMarker position={value} onPick={onPick} />
    </LeafletMap>
  );
}
