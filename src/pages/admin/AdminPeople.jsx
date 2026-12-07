import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorBanner, Page, Resource } from '../../components/common/Feedback';
import { FormField } from '../../components/forms/Fields';
import { OrderTable } from '../../components/orders/OrderParts';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/common/StatusBadge';
import Avatar from '../../components/common/Avatar';
import Modal, { ConfirmDialog } from '../../components/common/Modal';
import { useToast } from '../../contexts/ToastContext';
import useResource from '../../hooks/useResource';
import { adminApi, locationApi } from '../../services/api';
import { COLLECTOR_APPROVALS } from '../../utils/constants';
import { formatDate } from '../../utils/format';

function CustomerModal({ user, onClose }) {
  const { t } = useTranslation();
  const orders = useResource(async () => (await adminApi.orders()).filter((o) => o.customer_id === user.id), [user.id]);
  const rows = [
    [t('common.email'), user.email],
    [t('common.phone'), user.phone],
    [t('auth.address'), [user.address, user.area, user.city].filter(Boolean).join(', ') || t('common.notSet')],
    [t('auth.deliveryNotes'), user.delivery_notes || t('common.none')],
  ];
  return (
    <Modal title={user.full_name} onClose={onClose} wide>
      <dl className="kv">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>{t('admin.orderHistory')}</h3>
      <Resource resource={orders}>{(list) => <OrderTable orders={list} columns={['destination', 'date', 'status']} />}</Resource>
    </Modal>
  );
}

export function AdminUsers() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const users = useResource(adminApi.users);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [viewing, setViewing] = useState(null);
  const [suspending, setSuspending] = useState(null);

  const apply = async (user, next) => {
    await adminApi.setAccountStatus(user.id, next);
    setSuspending(null);
    showToast(t('admin.accountUpdated'));
    await users.reload();
  };

  return (
    <Page title={t('admin.usersTitle')} lead={t('admin.usersLead')}>
      <div className="filters">
        <FormField label={t('common.search')} name="search" type="search" placeholder={t('admin.searchUsers')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <FormField label={t('common.status')} name="filter" as="select" placeholder={t('common.all')} options={['ACTIVE', 'SUSPENDED'].map((s) => ({ value: s, label: t(`status.${s}`) }))} value={status} onChange={(e) => setStatus(e.target.value)} />
      </div>
      <Resource resource={users}>
        {(list) => {
          const term = search.trim().toLowerCase();
          const shown = list.filter(
            (u) => (!status || u.account_status === status) && (!term || [u.full_name, u.email, u.phone].some((v) => String(v).toLowerCase().includes(term))),
          );
          if (!shown.length) return <EmptyState title={t('admin.noUsers')} />;
          return (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('common.name')}</th>
                    <th>{t('common.email')}</th>
                    <th>{t('common.phone')}</th>
                    <th>{t('auth.area')}</th>
                    <th>{t('nav.orders')}</th>
                    <th>{t('common.status')}</th>
                    <th className="table__actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.full_name}</strong>
                      </td>
                      <td>{u.email}</td>
                      <td>{u.phone}</td>
                      <td>{u.area || '—'}</td>
                      <td>{u.order_count ?? '—'}</td>
                      <td>
                        <StatusBadge status={u.account_status} /> {!u.email_verified && <StatusBadge status="UNVERIFIED" />}
                      </td>
                      <td className="table__actions">
                        <Button size="sm" variant="ghost" onClick={() => setViewing(u)}>
                          {t('common.view')}
                        </Button>
                        {u.account_status === 'SUSPENDED' ? (
                          <Button size="sm" variant="ghost" onClick={() => apply(u, 'ACTIVE')}>
                            {t('admin.activate')}
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" className="btn--text-danger" onClick={() => setSuspending(u)}>
                            {t('admin.suspend')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }}
      </Resource>
      {viewing && <CustomerModal user={viewing} onClose={() => setViewing(null)} />}
      {suspending && (
        <ConfirmDialog
          title={t('admin.suspendTitle')}
          message={t('admin.suspendText', { name: suspending.full_name })}
          confirmLabel={t('admin.suspend')}
          onCancel={() => setSuspending(null)}
          onConfirm={() => apply(suspending, 'SUSPENDED')}
        />
      )}
    </Page>
  );
}

function CollectorProfile({ collector, onClose }) {
  const { t } = useTranslation();
  const rows = [
    [t('common.email'), collector.email],
    [t('common.phone'), collector.phone],
    [t('auth.address'), [collector.address, collector.area, collector.city].filter(Boolean).join(', ') || t('common.notSet')],
    [t('admin.statedStart'), collector.start_location_text || t('common.notSet')],
    [t('admin.startPoint'), collector.start_location?.name ?? t('common.notSet')],
    [t('admin.capacity'), collector.capacity],
    [t('admin.assigned'), collector.assigned_orders],
    [t('admin.experience'), collector.experience || t('common.none')],
    collector.rejection_reason && [t('order.rejectedReason'), collector.rejection_reason],
  ].filter(Boolean);
  return (
    <Modal title={collector.full_name} onClose={onClose}>
      <dl className="kv">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

function ApproveDialog({ collector, places, onCancel, onApprove }) {
  const { t } = useTranslation();
  const [start, setStart] = useState(collector.start_location_id ? String(collector.start_location_id) : '');
  const [capacity, setCapacity] = useState(String(collector.capacity));
  return (
    <ConfirmDialog
      title={t('admin.approveTitle')}
      message={t('admin.approveText', { name: collector.full_name })}
      variant="primary"
      confirmLabel={t('admin.approve')}
      disabled={!start || !/^[1-9]\d*$/.test(capacity)}
      onCancel={onCancel}
      onConfirm={() => onApprove({ start_location_id: Number(start), capacity: Number(capacity) })}
    >
      {collector.start_location_text && (
        <p className="muted">
          {t('admin.statedStart')}: {collector.start_location_text}
        </p>
      )}
      {!places.length && <p className="text-warning">{t('admin.needStart')}</p>}
      <FormField label={t('admin.startPoint')} name="start_location_id" as="select" options={places.map((p) => ({ value: p.id, label: p.name }))} value={start} onChange={(e) => setStart(e.target.value)} />
      <FormField label={t('admin.capacity')} name="capacity" type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
    </ConfirmDialog>
  );
}

export function AdminCollectors() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const collectors = useResource(adminApi.collectors);
  const places = useResource(async () => (await locationApi.list()).filter((l) => !l.owner_id));
  const [tab, setTab] = useState('PENDING');
  const [dialog, setDialog] = useState(null); // { type, collector }
  const [reason, setReason] = useState('');

  const act = async (collector, action, data) => {
    await adminApi.setCollector(collector.id, action, data);
    setDialog(null);
    setReason('');
    showToast(t('admin.collectorUpdated'));
    await collectors.reload();
  };

  return (
    <Page title={t('admin.collectorsTitle')} lead={t('admin.collectorsLead')}>
      <Resource resource={collectors}>
        {(list) => {
          const shown = list.filter((c) => c.approval_status === tab);
          return (
            <>
              <div className="tabs" role="tablist">
                {COLLECTOR_APPROVALS.map((s) => (
                  <button key={s} type="button" role="tab" data-tab={s} aria-selected={tab === s} className={`tabs__tab ${tab === s ? 'is-active' : ''}`} onClick={() => setTab(s)}>
                    {t(`status.${s}`)} ({list.filter((c) => c.approval_status === s).length})
                  </button>
                ))}
              </div>
              <ErrorBanner error={places.error} />
              {!shown.length ? (
                <EmptyState title={t('admin.noCollectors')} />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t('common.name')}</th>
                        <th>{t('admin.capacity')}</th>
                        <th>{t('admin.assigned')}</th>
                        <th>{t('admin.availability')}</th>
                        <th>{t('admin.startPoint')}</th>
                        <th>{t('common.status')}</th>
                        <th className="table__actions">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <span className="person">
                              <Avatar id={c.id} name={c.full_name} size={32} />
                              <span>
                                <strong>{c.full_name}</strong>
                                <small>{formatDate(c.created_at) !== '—' ? formatDate(c.created_at) : c.phone}</small>
                              </span>
                            </span>
                          </td>
                          <td>{c.capacity}</td>
                          <td>{c.assigned_orders}</td>
                          <td>
                            <StatusBadge status={c.available ? 'AVAILABLE' : 'UNAVAILABLE'} />
                          </td>
                          <td>{c.start_location?.name ?? c.start_location_text ?? '—'}</td>
                          <td>
                            <StatusBadge status={c.approval_status} /> {!c.email_verified && <StatusBadge status="UNVERIFIED" />}
                          </td>
                          <td className="table__actions">
                            <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'view', collector: c })}>
                              {t('common.view')}
                            </Button>
                            {['PENDING', 'REJECTED'].includes(c.approval_status) && (
                              <Button size="sm" onClick={() => setDialog({ type: 'approve', collector: c })}>
                                {t('admin.approve')}
                              </Button>
                            )}
                            {c.approval_status === 'PENDING' && (
                              <Button size="sm" variant="ghost" className="btn--text-danger" onClick={() => setDialog({ type: 'reject', collector: c })}>
                                {t('admin.reject')}
                              </Button>
                            )}
                            {c.approval_status === 'APPROVED' && (
                              <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'approve', collector: c })} aria-label={`${t('admin.startPoint')}: ${c.full_name}`}>
                                {t('admin.startPoint')}
                              </Button>
                            )}
                            {c.approval_status === 'APPROVED' && (
                              <Button size="sm" variant="ghost" className="btn--text-danger" onClick={() => setDialog({ type: 'suspend', collector: c })}>
                                {t('admin.suspend')}
                              </Button>
                            )}
                            {c.approval_status === 'SUSPENDED' && (
                              <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'reactivate', collector: c })}>
                                {t('admin.reactivate')}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </Resource>

      {dialog?.type === 'view' && <CollectorProfile collector={dialog.collector} onClose={() => setDialog(null)} />}
      {dialog?.type === 'approve' && (
        <ApproveDialog collector={dialog.collector} places={places.data ?? []} onCancel={() => setDialog(null)} onApprove={(data) => act(dialog.collector, 'approve', data)} />
      )}
      {dialog?.type === 'reject' && (
        <ConfirmDialog title={t('admin.rejectTitle')} message={dialog.collector.full_name} confirmLabel={t('admin.reject')} disabled={!reason.trim()} onCancel={() => setDialog(null)} onConfirm={() => act(dialog.collector, 'reject', { reason: reason.trim() })}>
          <FormField label={t('admin.rejectReason')} name="reason" as="textarea" value={reason} onChange={(e) => setReason(e.target.value)} />
        </ConfirmDialog>
      )}
      {['suspend', 'reactivate'].includes(dialog?.type) && (
        <ConfirmDialog
          title={t(`admin.${dialog.type}`)}
          message={dialog.collector.full_name}
          variant={dialog.type === 'suspend' ? 'danger' : 'primary'}
          onCancel={() => setDialog(null)}
          onConfirm={() => act(dialog.collector, dialog.type)}
        />
      )}
    </Page>
  );
}
