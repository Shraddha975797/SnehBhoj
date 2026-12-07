import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import StatusBadge from '../common/StatusBadge';
import { EmptyState } from '../common/Feedback';
import { PROGRESS_STAGES } from '../../utils/constants';
import { formatDate, formatDateTime, orderLabel } from '../../utils/format';

// A thin stage bar with the current status in words.
export function Progress({ status }) {
  const { t } = useTranslation();
  const reached = PROGRESS_STAGES.indexOf(status);
  if (reached < 0) return <StatusBadge status={status} />;
  return (
    <div className="progress" role="img" aria-label={`${t('order.progress')}: ${t(`status.${status}`)}`}>
      {PROGRESS_STAGES.map((stage, i) => (
        <span key={stage} className={i <= reached ? 'is-done' : ''} title={t(`status.${stage}`)} />
      ))}
    </div>
  );
}

// The same table for all three roles; `columns` picks what each one needs.
export function OrderTable({ orders, columns, linkTo, action, emptyTitle }) {
  const { t } = useTranslation();
  if (!orders.length) return <EmptyState title={emptyTitle ?? t('order.empty')} message={t('order.emptyText')} />;

  const cells = {
    customer: [t('order.customer'), (o) => o.customer?.full_name ?? '—'],
    pickup: [t('order.pickup'), (o) => o.pickup?.name ?? '—'],
    destination: [t('order.destination'), (o) => o.destination?.name ?? '—'],
    quantity: [t('order.tiffinsShort'), (o) => o.quantity],
    date: [t('order.date'), (o) => formatDate(o.delivery_date)],
    deadline: [t('order.deadline'), (o) => o.deadline_time],
    submitted: [t('order.submitted'), (o) => formatDateTime(o.created_at)],
    status: [t('common.status'), (o) => <StatusBadge status={o.status} />],
    collector: [t('order.collector'), (o) => o.collector?.full_name ?? <span className="muted">{t('order.notAssigned')}</span>],
    progress: [t('order.progress'), (o) => <Progress status={o.status} />],
    stop: [t('collector.stop'), (o) => o.stop_sequence ?? <span className="muted">{t('collector.notPlanned')}</span>],
  };

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>{t('order.id')}</th>
            {columns.map((key) => (
              <th key={key}>{cells[key][0]}</th>
            ))}
            {action && <th className="table__actions">{t('common.actions')}</th>}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>{linkTo ? <Link className="order-id" to={linkTo(order)}>{orderLabel(order.id)}</Link> : <strong>{orderLabel(order.id)}</strong>}</td>
              {columns.map((key) => (
                <td key={key}>{cells[key][1](order)}</td>
              ))}
              {action && <td className="table__actions">{action(order)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OrderFacts({ order, showCustomer, showCollector = true }) {
  const { t } = useTranslation();
  const rows = [
    showCustomer && [t('order.customer'), `${order.customer?.full_name ?? '—'}${order.customer?.phone ? ` · ${order.customer.phone}` : ''}`],
    [t('order.pickup'), order.pickup?.name ?? '—'],
    [t('order.destination'), order.destination?.name ?? '—'],
    [t('order.quantity'), order.quantity],
    [t('order.date'), formatDate(order.delivery_date)],
    [t('order.preferred'), order.preferred_time],
    [t('order.deadline'), order.deadline_time],
    [t('order.instructions'), order.instructions || t('common.none')],
    showCollector && [t('order.collector'), order.collector ? `${order.collector.full_name} · ${order.collector.phone}` : t('order.notAssigned')],
    [t('order.submitted'), formatDateTime(order.created_at)],
    order.rejection_reason && [t('order.rejectedReason'), order.rejection_reason],
  ].filter(Boolean);
  return (
    <dl className="kv">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StatusTimeline({ history }) {
  const { t } = useTranslation();
  return (
    <ol className="updates">
      {history.map((entry) => (
        <li key={`${entry.status}-${entry.at}`}>
          <span>{t(`status.${entry.status}`)}</span>
          <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
        </li>
      ))}
    </ol>
  );
}

// pickup and destination as places for a small map
export const orderPlaces = (orders) => {
  const seen = new Map();
  orders.forEach((o) => [o.pickup, o.destination].forEach((p) => p && seen.set(p.id, { ...p, lat: Number(p.lat), lng: Number(p.lng) })));
  return [...seen.values()];
};
