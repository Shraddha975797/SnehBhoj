import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banner, EmptyState, Figures, Page, Resource } from '../../components/common/Feedback';
import { OrderTable, OrderFacts, StatusTimeline, orderPlaces } from '../../components/orders/OrderParts';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/common/StatusBadge';
import { ConfirmDialog } from '../../components/common/Modal';
import { collectorColor } from '../../utils/collectors';
import NetworkMap from '../../components/map/NetworkMap';
import MapLegend from '../../components/map/MapLegend';
import RouteMap from '../../components/map/RouteMap';
import { Timeline } from '../../components/results/Results';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import useResource from '../../hooks/useResource';
import { collectorApi } from '../../services/api';
import { NEXT_COLLECTOR_STEP } from '../../utils/constants';
import { formatMinutes, orderLabel } from '../../utils/format';

// "Pending pickup" is how a collector sees an assigned or route-planned order.
const shown = (o) => (['ASSIGNED', 'ROUTE_PLANNED'].includes(o.status) ? 'PENDING_PICKUP' : o.status);

function ApprovalNotice({ status, reason }) {
  const { t } = useTranslation();
  const key = { PENDING: 'pending', REJECTED: 'rejected', SUSPENDED: 'suspended' }[status];
  if (!key) return null;
  return (
    <Banner tone={status === 'PENDING' ? 'warning' : 'error'} title={t(`collector.${key}Title`)}>
      {status === 'PENDING' ? t('collector.pendingText') : reason}
    </Banner>
  );
}

// Delivery pages are only for approved collectors.
export function ApprovedOnly({ title, children }) {
  const { user } = useAuth();
  const status = user.collector?.approval_status;
  if (status === 'APPROVED') return children;
  return (
    <Page title={title}>
      <ApprovalNotice status={status} reason={user.collector?.rejection_reason} />
    </Page>
  );
}

// The one allowed next step, with confirmation.
function StatusAction({ order, onDone }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const step = NEXT_COLLECTOR_STEP[order.status];
  if (!step) return null;
  return (
    <>
      <Button size="sm" onClick={() => setConfirming(true)} aria-label={`${t(step.action)}: ${orderLabel(order.id)}`}>
        {t(step.action)}
      </Button>
      {confirming && (
        <ConfirmDialog
          title={t('collector.updateTitle')}
          message={t('collector.updateText', { id: orderLabel(order.id), status: t(`status.${step.status}`) })}
          variant="primary"
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            await collectorApi.updateStatus(order.id, step.status);
            setConfirming(false);
            showToast(t('collector.updated'));
            await onDone();
          }}
        />
      )}
    </>
  );
}

const detail = (o) => `/collector/assignments/${o.id}`;

export function CollectorDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const data = useResource(collectorApi.dashboard);
  return (
    <Page title={t('collector.welcome', { name: user.full_name })} lead={t('collector.dashboardLead')}>
      <Resource resource={data}>
        {(d) => (
          <>
            <p>
              {t('collector.approvalStatus')}: <StatusBadge status={d.approval_status} />
            </p>
            <ApprovalNotice status={d.approval_status} reason={d.rejection_reason} />
            {d.approval_status === 'APPROVED' && (
              <>
                <Figures
                  items={[
                    { label: t('collector.assigned'), value: d.assigned_orders },
                    { label: t('collector.remaining'), value: d.remaining_capacity, note: `${t('profile.capacity')}: ${d.capacity}` },
                    { label: t('collector.active'), value: d.active_deliveries },
                    { label: t('collector.completed'), value: d.completed_deliveries, tone: 'good' },
                  ]}
                />
                <section>
                  <h2 className="rule-heading">{t('collector.today')}</h2>
                  {d.today?.length ? (
                    <OrderTable orders={d.today} columns={['pickup', 'destination', 'quantity', 'deadline', 'status']} linkTo={detail} action={(o) => <StatusAction order={o} onDone={data.reload} />} />
                  ) : (
                    <EmptyState title={t('collector.noToday')} />
                  )}
                </section>
              </>
            )}
          </>
        )}
      </Resource>
    </Page>
  );
}

function Assignments() {
  const { t } = useTranslation();
  const list = useResource(collectorApi.assignments);
  return (
    <Page title={t('collector.assignmentsTitle')} lead={t('collector.assignmentsLead')}>
      <Resource resource={list}>
        {(orders) =>
          orders.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    {['order.id', 'order.customer', 'order.pickup', 'order.destination', 'order.tiffinsShort', 'order.deadline', 'common.status', 'collector.stop'].map((key) => (
                      <th key={key}>{t(key)}</th>
                    ))}
                    <th className="table__actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link className="order-id" to={detail(o)}>
                          {orderLabel(o.id)}
                        </Link>
                      </td>
                      <td>{o.customer?.full_name}</td>
                      <td>{o.pickup?.name}</td>
                      <td>{o.destination?.name}</td>
                      <td>{o.quantity}</td>
                      <td>{o.deadline_time}</td>
                      <td>
                        <StatusBadge status={shown(o)} />
                      </td>
                      <td>{o.stop_sequence ?? <span className="muted">{t('collector.notPlanned')}</span>}</td>
                      <td className="table__actions">
                        <StatusAction order={o} onDone={list.reload} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('collector.noAssignments')} />
          )
        }
      </Resource>
    </Page>
  );
}

function AssignmentDetails() {
  const { t } = useTranslation();
  const { id } = useParams();
  const order = useResource(() => collectorApi.assignment(id), [id]);
  return (
    <Page
      title={`${t('collector.detail')} · ${orderLabel(id)}`}
      actions={
        <Link className="btn btn--secondary btn--md" to="/collector/assignments">
          {t('common.back')}
        </Link>
      }
    >
      <Resource resource={order}>
        {(o) => (
          <div className="desk desk--even">
            <section>
              <div className="toolbar">
                <StatusBadge status={shown(o)} />
                <StatusAction order={o} onDone={order.reload} />
              </div>
              <OrderFacts order={o} showCustomer showCollector={false} />
            </section>
            <section className="stack">
              <div>
                <NetworkMap locations={orderPlaces([o])} />
                <MapLegend lines={false} />
              </div>
              <div>
                <h2 className="rule-heading">{t('order.history')}</h2>
                <StatusTimeline history={o.history ?? []} />
              </div>
            </section>
          </div>
        )}
      </Resource>
    </Page>
  );
}

function CollectorRoute() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const data = useResource(collectorApi.route);
  return (
    <Page title={t('collector.routeTitle')} lead={t('collector.routeLead')}>
      <Resource resource={data}>
        {({ route, locations, edges }) => {
          const name = (id) => locations.find((l) => l.id === id)?.name ?? `#${id}`;
          if (!route) {
            return (
              <>
                <Banner tone="info">{t('collector.noRoute')}</Banner>
                <div>
                  <NetworkMap locations={locations} edges={edges} size="tall" />
                  <MapLegend />
                </div>
              </>
            );
          }
          const own = { ...route, collector_id: route.collector_id ?? user.id, collector_name: route.collector_name ?? user.full_name };
          return (
            <div className="itinerary">
              <section>
                <dl className="kv">
                  <div>
                    <dt>{t('collector.totalTime')}</dt>
                    <dd>{formatMinutes(own.total_time)}</dd>
                  </div>
                </dl>
                <h2 className="rule-heading">{t('collector.sequence')}</h2>
                <div className="route-card" style={{ '--collector-color': collectorColor(own.collector_id) }}>
                  <Timeline stops={own.stops} edges={edges} locationName={name} />
                </div>
              </section>
              <div className="itinerary__map">
                <RouteMap locations={locations} edges={edges} routes={[own]} selectedId={own.collector_id} />
              </div>
            </div>
          );
        }}
      </Resource>
    </Page>
  );
}

function History() {
  const { t } = useTranslation();
  const list = useResource(collectorApi.history);
  return (
    <Page title={t('collector.historyTitle')} lead={t('collector.historyLead')}>
      <Resource resource={list}>
        {(orders) => <OrderTable orders={orders} columns={['date', 'destination', 'quantity', 'status']} emptyTitle={t('collector.noHistory')} />}
      </Resource>
    </Page>
  );
}

const guard = (titleKey, Component) =>
  function Guarded() {
    const { t } = useTranslation();
    return (
      <ApprovedOnly title={t(titleKey)}>
        <Component />
      </ApprovedOnly>
    );
  };

export const CollectorAssignments = guard('collector.assignmentsTitle', Assignments);
export const CollectorAssignment = guard('collector.detail', AssignmentDetails);
export const CollectorRoutePage = guard('collector.routeTitle', CollectorRoute);
export const CollectorHistory = guard('collector.historyTitle', History);
