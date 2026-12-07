import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banner, Figures, Page, Resource } from '../../components/common/Feedback';
import { Progress, OrderTable, OrderFacts, StatusTimeline, orderPlaces } from '../../components/orders/OrderParts';
import { FormField } from '../../components/forms/Fields';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/common/StatusBadge';
import { ConfirmDialog } from '../../components/common/Modal';
import { ErrorBanner } from '../../components/common/Feedback';
import NetworkMap from '../../components/map/NetworkMap';
import MapLegend from '../../components/map/MapLegend';
import LocationManager from '../../components/locations/LocationManager';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import useResource from '../../hooks/useResource';
import useFormState from '../../hooks/useFormState';
import { locationApi, orderApi } from '../../services/api';
import { validateOrder } from '../../utils/validators';
import { ACTIVE_STATUSES, CLOSED_STATUSES, CUSTOMER_LOCATION_TYPES, MAX_TIFFINS_PER_ORDER } from '../../utils/constants';
import { formatDateTime, orderLabel, todayISO } from '../../utils/format';

const detail = (o) => `/customer/orders/${o.id}`;

export function CustomerDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const orders = useResource(orderApi.mine);
  return (
    <Page
      title={t('customer.welcome', { name: user.full_name })}
      lead={t('customer.dashboardLead')}
      actions={
        <Link className="btn btn--primary btn--md" to="/customer/orders/new">
          {t('customer.place')}
        </Link>
      }
    >
      <Resource resource={orders}>
        {(list) => {
          const count = (statuses) => list.filter((o) => statuses.includes(o.status)).length;
          return (
            <>
              <Figures
                items={[
                  { label: t('customer.total'), value: list.length },
                  { label: t('customer.pending'), value: count(['PENDING_APPROVAL']), tone: 'warn' },
                  { label: t('customer.approved'), value: count(['APPROVED']) },
                  { label: t('customer.active'), value: count(ACTIVE_STATUSES) },
                  { label: t('customer.completed'), value: count(['DELIVERED']), tone: 'good' },
                ]}
              />
              <section>
                <h2 className="rule-heading">{t('customer.recent')}</h2>
                <OrderTable orders={list.slice(0, 5)} columns={['destination', 'date', 'status', 'progress']} linkTo={detail} />
              </section>
            </>
          );
        }}
      </Resource>
    </Page>
  );
}

function OrderForm({ places }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const form = useFormState({
    initialValues: { pickup_location_id: '', destination_location_id: '', quantity: '1', delivery_date: todayISO(), preferred_time: '12:30', deadline_time: '13:00', instructions: '' },
    validate: (values) => validateOrder(values, byId),
    toPayload: (v) => ({
      ...v,
      pickup_location_id: Number(v.pickup_location_id),
      destination_location_id: Number(v.destination_location_id),
      quantity: Number(v.quantity),
      instructions: v.instructions.trim(),
    }),
    onSubmit: async (data) => {
      const order = await orderApi.create(data);
      showToast(t('customer.submitted'));
      navigate(`/customer/orders/${order.id}`);
    },
  });
  const { values, errors, handleChange } = form;
  const options = (type) => places.filter((p) => p.type === type).map((p) => ({ value: p.id, label: p.name }));
  const field = (name, label, extra) => <FormField label={label} name={name} value={values[name]} onChange={handleChange} error={errors[name]} {...extra} />;
  const chosen = [byId.get(Number(values.pickup_location_id)), byId.get(Number(values.destination_location_id))].filter(Boolean);
  const ready = options('HOME').length && options('OFFICE').length;

  return (
    <div className="desk desk--even">
      <section className="docket">
        {!ready && (
          <Banner tone="warning" action={<Link to="/customer/locations">{t('customer.addLocation')}</Link>}>
            {t('customer.needLocations')}
          </Banner>
        )}
        <form className="form order-form" onSubmit={form.handleSubmit} noValidate>
          <ErrorBanner error={form.submitError} />
          {field('pickup_location_id', t('order.pickup'), { as: 'select', options: options('HOME') })}
          {field('destination_location_id', t('order.destination'), { as: 'select', options: options('OFFICE') })}
          <div className="form__row">
            {field('quantity', t('order.quantity'), { type: 'number', min: 1, max: MAX_TIFFINS_PER_ORDER })}
            {field('delivery_date', t('order.date'), { type: 'date', min: todayISO() })}
          </div>
          <div className="form__row">
            {field('preferred_time', t('order.preferred'), { type: 'time' })}
            {field('deadline_time', t('order.deadline'), { type: 'time' })}
          </div>
          {field('instructions', t('order.instructions'), { as: 'textarea', optional: true })}
          <div className="form__actions">
            <Button type="submit" loading={form.saving} disabled={!ready}>
              {t('customer.submit')}
            </Button>
          </div>
        </form>
      </section>
      <section>
        <NetworkMap key={chosen.map((p) => p.id).join('-')} locations={chosen} />
        <p className="map-note">{t('customer.pickupHint')}</p>
      </section>
    </div>
  );
}

export function NewOrder() {
  const { t } = useTranslation();
  const places = useResource(orderApi.places);
  return (
    <Page title={t('customer.newTitle')} lead={t('customer.newLead')}>
      <Resource resource={places}>{(list) => <OrderForm places={list} />}</Resource>
    </Page>
  );
}

export function MyOrders({ history = false }) {
  const { t } = useTranslation();
  const orders = useResource(orderApi.mine, [history]);
  return (
    <Page title={t(history ? 'customer.historyTitle' : 'customer.ordersTitle')} lead={t(history ? 'customer.historyLead' : 'customer.ordersLead')}>
      <Resource resource={orders}>
        {(list) => (
          <OrderTable
            orders={history ? list.filter((o) => CLOSED_STATUSES.includes(o.status)) : list}
            columns={['pickup', 'destination', 'quantity', 'date', 'submitted', 'status', 'collector', 'progress']}
            linkTo={detail}
          />
        )}
      </Resource>
    </Page>
  );
}

export function CustomerOrderDetails() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { showToast } = useToast();
  const [cancelling, setCancelling] = useState(false);
  const order = useResource(() => orderApi.get(id), [id]);

  return (
    <Page
      title={`${t('order.id')} ${orderLabel(id)}`}
      actions={
        <Link className="btn btn--secondary btn--md" to="/customer/orders">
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
            <div className="desk desk--even">
              <section>
                <h2 className="rule-heading">{t('order.details')}</h2>
                <OrderFacts order={o} />
                <dl className="kv">
                  <div>
                    <dt>{t('order.approval')}</dt>
                    <dd>{o.approved_at ? t('order.approvedOn', { date: formatDateTime(o.approved_at) }) : o.status === 'PENDING_APPROVAL' ? t('order.awaiting') : t(`status.${o.status}`)}</dd>
                  </div>
                  <div>
                    <dt>{t('order.estimated')}</dt>
                    <dd>{o.estimated_arrival ? formatDateTime(o.estimated_arrival) : t('order.noEstimate')}</dd>
                  </div>
                </dl>
                {o.can_cancel && (
                  <Button variant="secondary" className="btn--text-danger" onClick={() => setCancelling(true)}>
                    {t('order.cancel')}
                  </Button>
                )}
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
            {cancelling && (
              <ConfirmDialog
                title={t('order.cancelTitle')}
                message={t('order.cancelText', { id: orderLabel(o.id) })}
                confirmLabel={t('order.cancel')}
                onCancel={() => setCancelling(false)}
                onConfirm={async () => {
                  await orderApi.cancel(o.id);
                  setCancelling(false);
                  showToast(t('order.cancelled'));
                  await order.reload();
                }}
              />
            )}
          </>
        )}
      </Resource>
    </Page>
  );
}

export function CustomerLocations() {
  const { t } = useTranslation();
  const locations = useResource(locationApi.list);
  return (
    <Page title={t('customer.locationsTitle')} lead={t('customer.locationsLead')}>
      <Resource resource={locations}>{(list) => <LocationManager locations={list} types={CUSTOMER_LOCATION_TYPES} onChanged={locations.reload} />}</Resource>
    </Page>
  );
}
