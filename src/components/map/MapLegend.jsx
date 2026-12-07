import { useTranslation } from 'react-i18next';
import { collectorColor } from '../../utils/collectors';

const PLACES = [
  { type: 'home', letter: 'H', key: 'status.HOME' },
  { type: 'station', letter: 'S', key: 'map.station' },
  { type: 'office', letter: 'O', key: 'status.OFFICE' },
];
const LINES = ['TRAIN', 'CYCLE', 'WALK', 'BLOCKED'];

// Without `routes`: network legend. With `routes`: one colour per collector.
export default function MapLegend({ routes, lines = true }) {
  const { t } = useTranslation();
  return (
    <div className="legend" aria-label={t('map.legend')}>
      <ul>
        {PLACES.map((place) => (
          <li key={place.type}>
            <span className={`pin pin--${place.type} pin--legend`} aria-hidden="true">
              <span className="pin__shape" />
              <span className="pin__letter">{place.letter}</span>
            </span>
            {t(place.key)}
          </li>
        ))}
      </ul>
      {routes ? (
        <ul>
          {routes.map((route) => (
            <li key={route.collector_id}>
              <span className="legend__line" style={{ borderTopColor: collectorColor(route.collector_id) }} aria-hidden="true" />
              {route.collector_name}
            </li>
          ))}
        </ul>
      ) : (
        lines && (
          <ul>
            {LINES.map((line) => (
              <li key={line}>
                <span className={`legend__line legend__line--${line.toLowerCase()}`} aria-hidden="true" />
                {t(`status.${line}`)}
              </li>
            ))}
          </ul>
        )
      )}
      {(routes || lines) && <p>{t('map.straight')}</p>}
    </div>
  );
}
