import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Page, Resource, EmptyState } from '../../components/common/Feedback';
import { OrderTable, OrderFacts, Progress, StatusTimeline, orderPlaces } from '../../components/orders/OrderParts';
import { FormField } from '../../components/forms/Fields';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/common/StatusBadge';
import Avatar from '../../components/common/Avatar';
import { ConfirmDialog } from '../../components/common/Modal';
import NetworkMap from '../../components/map/NetworkMap';
import MapLegend from '../../components/map/MapLegend';
import { useToast } from '../../contexts/ToastContext';
import useResource from '../../hooks/useResource';
import { adminApi } from '../../services/api';
import { ACTIVE_STATUSES } from '../../utils/constants';
import { formatDate, orderLabel } from '../../utils/format';

const FILTERS = [
  ['all', 'common.all', null],
  ['pending', 'status.PENDING', ['PENDING_APPROVAL']],
  ['approved', 'status.APPROVED', ['APPROVED']],
  ['assigned', 'status.ASSIGNED', ['ASSIGNED', 'ROUTE_PLANNED']],
  ['active', 'admin.filterActive', ['PICKED_UP', 'OUT_FOR_DELIVERY']],
  ['delivered', 'status.DELIVERED', ['DELIVERED']],
  ['rejected', 'status.REJECTED', ['REJECTED']],
  ['cancelled', 'status.CANCELLED', ['CANCELLED']],
];

export function AdminOrders() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('all');
  const orders = useResource(adminApi.orders);
  return (
    <Page title={t('admin.ordersTitle')} lead={t('admin.ordersLead')}>
      <Resource resource={orders}>
        {(list) => {
          const matching = (statuses) => (statuses ? list.filter((o) => statuses.includes(o.status)) : list);
          return (
            <>
              <div className="chips" role="group">
                {FILTERS.map(([key, label, statuses]) => (
                  <button key={key} type="button" data-filter={key} className={`chip ${filter === key ? 'is-active' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                    {t(label)} <span>{matching(statuses).length}</span>
                  </button>
                ))}
              </div>
              <OrderTable
                orders={matching(FILTERS.find(([key]) => key === filter)[2])}
                columns={['customer', 'pickup', 'destination', 'quantity', 'date', 'deadline', 'status', 'collector']}
                linkTo={(o) => `/admin/orders/${o.id}`}
                action={(o) => (
                  <Link className="btn btn--ghost btn--sm" to={`/admin/orders/${o.id}`}>
                    {t('common.view')}
                  </Link>
                )}
              />
            </>
          );
        }}
      </Resource>
    </Page>
  );
}

// The backend has no single-order admin endpoint in the proposal, so the list is filtered.
const useAdminOrder = (id) =>
  useResource(async () => {
    const found = (await adminApi.orders()).find((o) => o.id === Number(id));
    if (!found) throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
    return found;
  }, [id]);

export function AdminOrderDetails() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const order = useAdminOrder(id);
  const [dialog, setDialog] = useState(null); // 'approve' | 'reject'
  const [reason, setReason] = useState('');

  const finish = async (message) => {
    setDialog(null);
    showToast(t(message));
    await order.reload();
  };

  return (
    <Page
      title={`${t('order.id')} ${orderLabel(id)}`}
      actions={
        <Link className="btn btn--secondary btn--md" to="/admin/orders">
          {t('common.back')}
        </Link>
      }
    >
      <Resource resource={order}>
        {(o) => (
          <>
            <section className="status-strip">
              <StatusBadge status={o.status} />
              <Progress status={o.status} />
            </section>
            <div className="toolbar">
              {o.status === 'PENDING_APPROVAL' && (
                <>
                  <Button onClick={() => setDialog('approve')}>{t('admin.approveOrder')}</Button>
                  <Button variant="secondary" className="btn--text-danger" onClick={() => setDialog('reject')}>
                    {t('admin.rejectOrder')}
                  </Button>
                </>
              )}
              {o.status === 'APPROVED' && <Button onClick={() => navigate(`/admin/orders/${o.id}/assign`)}>{t('admin.allocate')}</Button>}
              {o.can_reassign && (
                <Button variant="secondary" onClick={() => navigate(`/admin/orders/${o.id}/assign`)}>
                  {t('admin.reassign')}
                </Button>
              )}
              {o.collector && (
                <Link className="btn btn--secondary btn--md" to="/admin/routes">
                  {t('admin.viewRoute')}
                </Link>
              )}
              {ACTIVE_STATUSES.includes(o.status) && (
                <Link className="btn btn--secondary btn--md" to="/admin/deliveries">
                  {t('admin.monitor')}
                </Link>
              )}
            </div>
            <div className="desk desk--even">
              <section>
                <h2 className="rule-heading">{t('order.details')}</h2>
                <OrderFacts order={o} showCustomer />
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

            {dialog === 'approve' && (
              <ConfirmDialog
                title={t('admin.approveOrder')}
                message={`${orderLabel(o.id)} · ${o.customer?.full_name} · ${formatDate(o.delivery_date)}`}
                variant="primary"
                confirmLabel={t('admin.approve')}
                onCancel={() => setDialog(null)}
                onConfirm={async () => {
                  await adminApi.approveOrder(o.id);
                  await finish('admin.orderApproved');
                }}
              />
            )}
            {dialog === 'reject' && (
              <ConfirmDialog
                title={t('admin.rejectOrder')}
                confirmLabel={t('admin.reject')}
                disabled={!reason.trim()}
                onCancel={() => setDialog(null)}
                onConfirm={async () => {
                  await adminApi.rejectOrder(o.id, reason.trim());
                  await finish('admin.orderRejected');
                }}
              >
                <FormField label={t('order.rejectedReason')} name="reason" as="textarea" value={reason} onChange={(e) => setReason(e.target.value)} />
              </ConfirmDialog>
            )}
          </>
        )}
      </Resource>
    </Page>
  );
}

export function AllocateCollector() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const order = useAdminOrder(id);
  const candidates = useResource(() => adminApi.eligibleCollectors(id), [id]);
  const [chosen, setChosen] = useState(null);

  return (
    <Page
      title={t('admin.allocateTitle')}
      lead={order.data && t('admin.allocateLead', { id: orderLabel(id), count: order.data.quantity, date: formatDate(order.data.delivery_date) })}
      actions={
        <Link className="btn btn--secondary btn--md" to={`/admin/orders/${id}`}>
          {t('common.back')}
        </Link>
      }
    >
      <Resource resource={candidates}>
        {(list) =>
          list.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('common.name')}</th>
                    <th>{t('admin.assigned')}</th>
                    <th>{t('admin.capacity')}</th>
                    <th>{t('admin.remaining')}</th>
                    <th>{t('admin.startPoint')}</th>
                    <th>{t('admin.availability')}</th>
                    <th>{t('common.status')}</th>
                    <th className="table__actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <span className="person">
                          <Avatar id={c.id} name={c.full_name} size={32} />
                          <strong>{c.full_name}</strong>
                        </span>
                      </td>
                      <td>{c.assigned_orders}</td>
                      <td>{c.capacity}</td>
                      <td>{c.remaining_capacity}</td>
                      <td>{c.start_location?.name ?? t('common.notSet')}</td>
                      <td>
                        <StatusBadge status={c.available ? 'AVAILABLE' : 'UNAVAILABLE'} />
                      </td>
                      <td>{c.eligible ? t('admin.eligible') : <span className="text-warning">{c.reasons.map((r) => t(`admin.why.${r}`, { defaultValue: r })).join(', ')}</span>}</td>
                      <td className="table__actions">
                        <Button size="sm" disabled={!c.eligible} onClick={() => setChosen(c)} aria-label={`${t('admin.choose')}: ${c.full_name}`}>
                          {t('admin.choose')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('admin.noEligibleCollectors')}>
              <Link to="/admin/collectors">{t('nav.collectors')}</Link>
            </EmptyState>
          )
        }
      </Resource>
      {chosen && (
        <ConfirmDialog
          title={t('admin.confirmTitle')}
          message={t('admin.confirmText', { id: orderLabel(id), name: chosen.full_name })}
          variant="primary"
          onCancel={() => setChosen(null)}
          onConfirm={async () => {
            await adminApi.assign(Number(id), chosen.id); // the server checks eligibility again
            showToast(t('admin.allocated'));
            navigate(`/admin/orders/${id}`);
          }}
        />
      )}
    </Page>
  );
}
