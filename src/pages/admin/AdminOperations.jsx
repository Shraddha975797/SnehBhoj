import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banner, EmptyState, ErrorBanner, Figures, Loading, Page, Resource } from '../../components/common/Feedback';
import { OrderTable } from '../../components/orders/OrderParts';
import { FormField } from '../../components/forms/Fields';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import LocationManager from '../../components/locations/LocationManager';
import { ConnectionForm, ConnectionTable } from '../../components/locations/Connections';
import Results from '../../components/results/Results';
import { useToast } from '../../contexts/ToastContext';
import useResource from '../../hooks/useResource';
import { adminApi, edgeApi, locationApi } from '../../services/api';
import { ACTIVE_STATUSES, LOCATION_TYPES } from '../../utils/constants';
import { formatDate, formatDateTime, formatMinutes, formatPercent, orderLabel, todayISO } from '../../utils/format';

export function AdminDashboard() {
  const { t } = useTranslation();
  const stats = useResource(adminApi.dashboard);
  return (
    <Page title={t('admin.dashboardTitle')} lead={t('admin.dashboardLead')}>
      <Resource resource={stats}>
        {(s) => {
          const waiting = [
            [s.pending_orders, 'admin.pendingOrders', '/admin/orders'],
            [s.pending_collectors, 'admin.pendingCollectors', '/admin/collectors'],
            [s.approved_orders, 'admin.approvedOrders', '/admin/orders'],
          ].filter(([count]) => count > 0);
          return (
            <>
              <Figures
                items={[
                  { label: t('admin.users'), value: s.users },
                  { label: t('admin.collectors'), value: s.collectors, note: `${t('admin.availableCollectors')}: ${s.available_collectors}` },
                  { label: t('admin.orders'), value: s.orders },
                  { label: t('admin.activeDeliveries'), value: s.active_deliveries },
                  { label: t('admin.completedDeliveries'), value: s.completed_deliveries, tone: 'good' },
                ]}
              />
              <div className="desk desk--even">
                <section>
                  <h2 className="rule-heading">{t('admin.attention')}</h2>
                  {waiting.length ? (
                    <ul className="readiness">
                      {waiting.map(([count, label, to]) => (
                        <li key={label}>
                          <Link to={to}>{t(label)}</Link>
                          <span>{count}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">{t('admin.nothingWaiting')}</p>
                  )}
                </section>
                <section>
                  <h2 className="rule-heading">{t('admin.recent')}</h2>
                  {s.recent_activity?.length ? (
                    <ol className="updates">
                      {s.recent_activity.map((a, i) => (
                        <li key={`${a.at}-${i}`}>
                          <span>
                            {t(`admin.activity.${a.type}`, {
                              order: a.order_id ? orderLabel(a.order_id) : '',
                              name: a.name,
                              status: a.status ? t(`status.${a.status}`) : '',
                            })}
                          </span>
                          <time dateTime={a.at}>{formatDateTime(a.at)}</time>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="muted">{t('admin.noActivity')}</p>
                  )}
                </section>
              </div>
            </>
          );
        }}
      </Resource>
    </Page>
  );
}

export function AdminNetwork() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const network = useResource(async () => {
    const [locations, edges] = await Promise.all([locationApi.list(), edgeApi.list()]);
    return { locations, edges };
  });
  return (
    <Page title={t('admin.networkTitle')} lead={t('admin.networkLead')}>
      <Resource resource={network}>
        {({ locations, edges }) => (
          <>
            <LocationManager
              locations={locations}
              edges={edges}
              types={LOCATION_TYPES}
              showOwner
              onChanged={network.reload}
              extraTab={{
                label: t('edges.add'),
                content: (
                  <ConnectionForm
                    locations={locations}
                    edges={edges}
                    onSubmit={async (data) => {
                      await edgeApi.create(data);
                      showToast(t('edges.added'));
                      await network.reload();
                    }}
                  />
                ),
              }}
            />
            <ConnectionTable locations={locations} edges={edges} onChanged={network.reload} />
          </>
        )}
      </Resource>
    </Page>
  );
}

const toggle = (set, id) => (set.includes(id) ? set.filter((x) => x !== id) : [...set, id]);

export function AdminRoutes() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [date, setDate] = useState(todayISO());
  const [startTime, setStartTime] = useState('10:00');
  const [twoOpt, setTwoOpt] = useState(true);
  const [orderIds, setOrderIds] = useState(null); // null = all eligible
  const [collectorIds, setCollectorIds] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const data = useResource(async () => {
    const [orders, collectors, locations, edges, runs] = await Promise.all([
      adminApi.orders(), adminApi.collectors(), locationApi.list(), edgeApi.list(), adminApi.runs(),
    ]);
    // show the newest saved run until a new one is made
    if (runs.length) {
      const newest = [...runs].sort((a, b) => b.id - a.id)[0];
      adminApi.run(newest.id).then((run) => setResult((current) => current ?? run)).catch(() => {});
    }
    return { orders, collectors, locations, edges };
  });

  return (
    <Page title={t('admin.routesTitle')} lead={t('admin.routesLead')}>
      <Resource resource={data}>
        {({ orders, collectors, locations, edges }) => {
          const eligibleOrders = orders.filter((o) => o.delivery_date === date && ['ASSIGNED', 'ROUTE_PLANNED'].includes(o.status));
          const eligibleCollectors = collectors.filter((c) => c.approval_status === 'APPROVED' && c.available);
          const chosenOrders = (orderIds ?? eligibleOrders.map((o) => o.id)).filter((id) => eligibleOrders.some((o) => o.id === id));
          const chosenCollectors = collectorIds ?? eligibleCollectors.map((c) => c.id);

          const run = async () => {
            setError(null);
            setRunning(true);
            try {
              setResult(await adminApi.optimize({ date, start_time: startTime, use_two_opt: twoOpt, order_ids: chosenOrders, collector_ids: chosenCollectors }));
              showToast(t('admin.optimised'));
            } catch (err) {
              setError(err);
            } finally {
              setRunning(false);
            }
          };

          return (
            <>
              <section className="panel planner">
                <div className="filters">
                  <FormField label={t('admin.runDate')} name="date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setOrderIds(null); }} />
                  <FormField label={t('admin.startTime')} name="start_time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                  <label className="check">
                    <input type="checkbox" checked={twoOpt} onChange={(e) => setTwoOpt(e.target.checked)} />
                    {t('admin.twoOpt')}
                  </label>
                </div>
                <div className="planner__lists">
                  <fieldset>
                    <legend>{t('admin.selectOrders')}</legend>
                    {eligibleOrders.map((o) => (
                      <label key={o.id} className="check">
                        <input type="checkbox" checked={chosenOrders.includes(o.id)} onChange={() => setOrderIds(toggle(chosenOrders, o.id))} />
                        {orderLabel(o.id)} · {o.destination?.name} · {t('common.tiffins', { count: o.quantity })} · {o.collector?.full_name}
                      </label>
                    ))}
                    {!eligibleOrders.length && <p className="muted">{t('admin.noEligibleOrders')}</p>}
                  </fieldset>
                  <fieldset>
                    <legend>{t('admin.selectCollectors')}</legend>
                    {eligibleCollectors.map((c) => (
                      <label key={c.id} className="check">
                        <input type="checkbox" checked={chosenCollectors.includes(c.id)} onChange={() => setCollectorIds(toggle(chosenCollectors, c.id))} />
                        {c.full_name} · {c.start_location?.name ?? t('common.notSet')}
                      </label>
                    ))}
                    {!eligibleCollectors.length && <p className="muted">{t('admin.noEligibleCollectors')}</p>}
                  </fieldset>
                </div>
                <p className="muted">{t('admin.networkWarning')}</p>
                <ErrorBanner error={error} />
                <div className="form__actions">
                  <Button onClick={run} loading={running}>
                    {t('admin.optimise')}
                  </Button>
                </div>
              </section>
              {running && <Loading message={t('admin.optimising')} />}
              {!running && result && <Results key={result.run_id} result={result} locations={locations} edges={edges} />}
            </>
          );
        }}
      </Resource>
    </Page>
  );
}

export function AdminDeliveries() {
  const { t } = useTranslation();
  const orders = useResource(async () => (await adminApi.orders()).filter((o) => ACTIVE_STATUSES.includes(o.status)));
  const mark = (done) => <span className={done ? 'text-success' : 'muted'}>{t(done ? 'admin.done' : 'admin.waiting')}</span>;
  return (
    <Page
      title={t('admin.deliveriesTitle')}
      lead={t('admin.deliveriesLead')}
      actions={
        <Button variant="secondary" onClick={orders.reload}>
          {t('common.retry')}
        </Button>
      }
    >
      <Resource resource={orders}>
        {(list) =>
          list.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('order.id')}</th>
                    <th>{t('order.collector')}</th>
                    <th>{t('common.status')}</th>
                    <th>{t('order.pickup')}</th>
                    <th>{t('status.PICKUP')}</th>
                    <th>{t('order.destination')}</th>
                    <th>{t('admin.dropoff')}</th>
                    <th>{t('order.deadline')}</th>
                    <th className="table__actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link className="order-id" to={`/admin/orders/${o.id}`}>
                          {orderLabel(o.id)}
                        </Link>
                      </td>
                      <td>{o.collector?.full_name}</td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                      <td>{o.pickup?.name}</td>
                      <td>{mark(['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status))}</td>
                      <td>{o.destination?.name}</td>
                      <td>{mark(false)}</td>
                      <td>
                        {formatDate(o.delivery_date)} · {o.deadline_time}
                      </td>
                      <td className="table__actions">
                        <Link className="btn btn--ghost btn--sm" to="/admin/routes">
                          {t('admin.viewRoute')}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('admin.noDeliveries')} />
          )
        }
      </Resource>
    </Page>
  );
}

export function AdminReports() {
  const { t } = useTranslation();
  const [detail, setDetail] = useState(null);
  const report = useResource(async () => {
    const [runs, orders, collectors, locations, edges] = await Promise.all([
      adminApi.runs(), adminApi.orders(), adminApi.collectors(), locationApi.list(), edgeApi.list(),
    ]);
    return { runs: [...runs].sort((a, b) => b.id - a.id), orders, collectors, locations, edges };
  });

  const open = async (id) => {
    setDetail({ loading: true });
    try {
      setDetail({ run: await adminApi.run(id) });
    } catch (error) {
      setDetail({ error });
    }
  };

  return (
    <Page title={t('admin.reportsTitle')} lead={t('admin.reportsLead')}>
      <Resource resource={report}>
        {({ runs, orders, collectors, locations, edges }) => (
          <>
            <section>
              <h2 className="rule-heading">{t('admin.runs')}</h2>
              {runs.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t('results.run')}</th>
                        <th>{t('common.date')}</th>
                        <th>{t('results.collectors')}</th>
                        <th>{t('results.naive')}</th>
                        <th>{t('results.optimised')}</th>
                        <th>{t('results.timeSaved')}</th>
                        <th className="table__actions">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {runs.map((r) => (
                        <tr key={r.id}>
                          <td>#{r.id}</td>
                          <td>{formatDateTime(r.created_at)}</td>
                          <td>{r.collector_count}</td>
                          <td>{formatMinutes(r.naive_time)}</td>
                          <td>{formatMinutes(r.optimized_time)}</td>
                          <td className="text-success">
                            {formatMinutes(r.saved_min)} ({formatPercent(r.saved_percent)})
                          </td>
                          <td className="table__actions">
                            <Button size="sm" variant="ghost" onClick={() => open(r.id)}>
                              {t('results.viewDetails')}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title={t('admin.noRuns')} />
              )}
            </section>
            <section>
              <h2 className="rule-heading">{t('admin.workload')}</h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('common.name')}</th>
                      <th>{t('admin.active')}</th>
                      <th>{t('admin.delivered')}</th>
                      <th>{t('admin.tiffinsDelivered')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {collectors.map((c) => {
                      const mine = orders.filter((o) => o.collector?.id === c.id);
                      const done = mine.filter((o) => o.status === 'DELIVERED');
                      return (
                        <tr key={c.id}>
                          <td>{c.full_name}</td>
                          <td>{mine.filter((o) => ACTIVE_STATUSES.includes(o.status)).length}</td>
                          <td>{done.length}</td>
                          <td>{done.reduce((sum, o) => sum + o.quantity, 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <h2 className="rule-heading">{t('admin.completed')}</h2>
              <OrderTable orders={orders.filter((o) => o.status === 'DELIVERED')} columns={['customer', 'destination', 'quantity', 'date', 'collector']} linkTo={(o) => `/admin/orders/${o.id}`} />
            </section>
            {detail && (
              <Modal title={t('results.viewDetails')} onClose={() => setDetail(null)} wide>
                {detail.loading && <Loading />}
                <ErrorBanner error={detail.error} />
                {detail.run && (detail.run.routes.length ? <Results result={detail.run} locations={locations} edges={edges} /> : <Banner>{t('results.none')}</Banner>)}
              </Modal>
            )}
          </>
        )}
      </Resource>
    </Page>
  );
}
