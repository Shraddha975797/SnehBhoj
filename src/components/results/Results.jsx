import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner, EmptyState, Figures } from '../common/Feedback';
import Avatar from '../common/Avatar';
import StatusBadge from '../common/StatusBadge';
import RouteMap from '../map/RouteMap';
import { collectorColor } from '../../utils/collectors';
import { formatDateTime, formatMinutes, formatPercent, orderLabel } from '../../utils/format';

// Displays an optimisation result exactly as the backend returned it.

export function Timeline({ stops, edges = [], locationName }) {
  const { t } = useTranslation();
  // display lookup only: is there a direct train connection between consecutive stops?
  const train = (a, b) => edges.find((e) => e.mode === 'TRAIN' && ((e.from_id === a && e.to_id === b) || (e.from_id === b && e.to_id === a)));
  return (
    <ol className="timeline">
      {stops.map((stop, i) => {
        const previous = stops[i - 1];
        const leg = previous && train(previous.location_id, stop.location_id);
        const minutes = leg && (stop.arrival_min !== undefined ? stop.arrival_min - previous.arrival_min : leg.time_min);
        return (
          <li key={stop.stop_order}>
            {leg && <p className="timeline__leg">{t('results.byTrain', { minutes })}</p>}
            <div className={`timeline__stop timeline__stop--${String(stop.action).toLowerCase()}`}>
              <span className="timeline__time">{formatMinutes(stop.arrival_min)}</span>
              <div className="timeline__body">
                <strong>{locationName(stop.location_id)}</strong>
                <div className="timeline__meta">
                  <StatusBadge status={stop.action} />
                  {stop.order_ids.length > 0 && <span>{stop.order_ids.map(orderLabel).join(', ')}</span>}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Comparison({ summary }) {
  const { t } = useTranslation();
  const { naive_time: naive, optimized_time: optimised, saved_percent: percent, saved_min: saved } = summary;
  const longest = Math.max(naive, optimised, 1);
  const rows = [
    ['naive', t('results.naivePlan'), t('results.naiveNote'), naive],
    ['optimized', t('results.optPlan'), t('results.optNote'), optimised],
  ];
  return (
    <section className="panel">
      <div className="panel__header">
        <h2>{t('results.compare')}</h2>
        <span className={`badge ${saved > 0 ? 'badge--teal' : 'badge--orange'}`}>
          {saved === 0 ? t('results.noChange') : t(saved > 0 ? 'results.faster' : 'results.slower', { percent: formatPercent(Math.abs(percent)) })}
        </span>
      </div>
      <div className="compare">
        {rows.map(([key, title, note, value]) => (
          <div key={key} className="compare__row">
            <div className="compare__label">
              <strong>{title}</strong>
              <span>{note}</span>
            </div>
            <div className="compare__track">
              <div className={`compare__bar compare__bar--${key}`} style={{ width: `${(value / longest) * 100}%` }}>
                {formatMinutes(value)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Warnings({ warnings, locationName }) {
  const { t } = useTranslation();
  if (!warnings.length) {
    return (
      <Banner tone="success" title={t('results.noWarnings')}>
        {t('results.noWarningsText')}
      </Banner>
    );
  }
  return (
    <section className="panel panel--warning">
      <div className="panel__header">
        <h2>{t('results.warnings')}</h2>
        <span className="badge badge--orange">{t('results.atRisk', { count: warnings.length })}</span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t('order.id')}</th>
              <th>{t('order.destination')}</th>
              <th>{t('results.arrival')}</th>
              <th>{t('order.deadline')}</th>
              <th>{t('results.delay')}</th>
            </tr>
          </thead>
          <tbody>
            {warnings.map((w) => (
              <tr key={w.order_id}>
                <td>
                  <strong>{orderLabel(w.order_id)}</strong>
                </td>
                <td>{locationName(w.dest_id)}</td>
                <td>{formatMinutes(w.arrival_min)}</td>
                <td>{formatMinutes(w.deadline_min)}</td>
                <td className="text-warning">+{formatMinutes(w.delay_min ?? w.arrival_min - w.deadline_min)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Results({ result, locations, edges }) {
  const { t } = useTranslation();
  const [view, setView] = useState(null); // collector id, 'all', or null = first
  const { summary, routes, warnings } = result;
  const selected = view === 'all' ? null : (routes.find((r) => r.collector_id === view) ?? routes[0] ?? null);
  const locationName = (id) => locations.find((l) => l.id === id)?.name ?? `#${id}`;
  const headline =
    summary.saved_min > 0
      ? t('results.saved', { time: formatMinutes(summary.saved_min) })
      : summary.saved_min === 0
        ? t('results.same')
        : t('results.longer', { time: formatMinutes(-summary.saved_min) });

  return (
    <>
      <section className="verdict">
        <p className="muted">
          {t('results.run')} #{result.run_id} · {formatDateTime(result.created_at)}
        </p>
        <h2>{headline}</h2>
      </section>
      <Figures
        items={[
          { label: t('results.naive'), value: formatMinutes(summary.naive_time) },
          { label: t('results.optimised'), value: formatMinutes(summary.optimized_time) },
          { label: t('results.timeSaved'), value: formatMinutes(summary.saved_min), tone: 'good' },
          { label: t('results.improvement'), value: formatPercent(summary.saved_percent), tone: 'good' },
          { label: t('results.collectors'), value: summary.collectors_used },
          { label: t('results.orders'), value: summary.orders_assigned },
        ]}
      />
      <Comparison summary={summary} />
      {routes.length ? (
        <section>
          <h2 className="rule-heading">{t('results.onMap')}</h2>
          <div className="chips" role="group">
            <button type="button" className={`chip ${view === 'all' ? 'is-active' : ''}`} onClick={() => setView('all')}>
              {t('results.allRoutes')}
            </button>
            {routes.map((r) => (
              <button
                key={r.collector_id}
                type="button"
                className={`chip chip--collector ${selected?.collector_id === r.collector_id ? 'is-active' : ''}`}
                style={{ '--collector-color': collectorColor(r.collector_id) }}
                aria-pressed={selected?.collector_id === r.collector_id}
                onClick={() => setView(r.collector_id)}
              >
                <i className="chip__dot" aria-hidden="true" />
                {r.collector_name}
              </button>
            ))}
          </div>
          <div className="itinerary">
            <div>
              {routes.map((route) => {
                const open = selected?.collector_id === route.collector_id;
                const late = warnings.filter((w) => w.collector_id === route.collector_id).length;
                return (
                  <article key={route.collector_id} className={`route-card ${open ? 'is-selected' : ''}`} style={{ '--collector-color': collectorColor(route.collector_id) }}>
                    <button type="button" className="route-card__head" onClick={() => setView(route.collector_id)} aria-expanded={open}>
                      <Avatar id={route.collector_id} name={route.collector_name} size={40} />
                      <span className="route-card__title">
                        <h3>{route.collector_name}</h3>
                        <span className="muted">{t('results.startsAt', { place: locationName(route.start_location_id) })}</span>
                      </span>
                      <StatusBadge status={late ? 'LATE' : 'ON_TIME'} count={late} />
                    </button>
                    <dl className="route-card__stats">
                      <div>
                        <dt>{t('results.tiffins')}</dt>
                        <dd>{route.tiffin_count}</dd>
                      </div>
                      <div>
                        <dt>{t('results.routeTime')}</dt>
                        <dd>{formatMinutes(route.total_time)}</dd>
                      </div>
                      {route.naive_time !== undefined && (
                        <div>
                          <dt>{t('results.naive')}</dt>
                          <dd>{formatMinutes(route.naive_time)}</dd>
                        </div>
                      )}
                    </dl>
                    {open && <Timeline stops={route.stops} edges={edges} locationName={locationName} />}
                  </article>
                );
              })}
            </div>
            <div className="itinerary__map">
              <RouteMap locations={locations} edges={edges} routes={routes} selectedId={selected?.collector_id ?? null} />
            </div>
          </div>
        </section>
      ) : (
        <EmptyState title={t('results.none')} />
      )}
      <Warnings warnings={warnings} locationName={locationName} />
    </>
  );
}
