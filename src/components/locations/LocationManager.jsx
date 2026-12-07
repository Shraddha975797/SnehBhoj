import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import NetworkMap from '../map/NetworkMap';
import MapLegend from '../map/MapLegend';
import LocationForm from './LocationForm';
import Modal, { ConfirmDialog } from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import Button from '../common/Button';
import { EmptyState } from '../common/Feedback';
import { useToast } from '../../contexts/ToastContext';
import { locationApi } from '../../services/api';
import { hasPosition } from '../../utils/constants';

// Map + form + table for places. Customers manage their own; admins manage all of them.
//   tabs: optional extra form (the admin's connection form) shown beside "Add location"
export default function LocationManager({ locations, edges = [], types, showOwner = false, onChanged, extraTab }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [tab, setTab] = useState('location');
  const [picked, setPicked] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const done = async (message) => {
    await onChanged();
    showToast(t(message));
  };
  const add = async (data) => {
    await locationApi.create(data);
    setPicked(null);
    await done('locations.added');
  };
  const update = async (data) => {
    await locationApi.update(editing.id, data);
    setEditing(null);
    await done('locations.updated');
  };
  const remove = async () => {
    await locationApi.remove(deleting.id);
    setDeleting(null);
    await done('locations.deleted');
  };

  return (
    <>
      <div className="atlas">
        <section>
          <NetworkMap
            locations={locations}
            edges={edges}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onPick={(position) => {
              setPicked(position);
              setTab('location');
            }}
            picked={picked}
            size="tall"
          />
          <p className="map-note">{t('locations.hint')}</p>
          {!extraTab && <p className="map-note">{t('locations.customerNote')}</p>}
          <MapLegend lines={Boolean(extraTab)} />
        </section>
        <section className="panel">
          {extraTab && (
            <div className="tabs" role="tablist">
              {[['location', t('locations.add')], ['extra', extraTab.label]].map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tabs__tab ${tab === key ? 'is-active' : ''}`} onClick={() => setTab(key)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === 'location' ? (
            <LocationForm types={types} locations={locations} picked={picked} onClearPick={() => setPicked(null)} onSubmit={add} />
          ) : (
            extraTab.content
          )}
        </section>
      </div>

      <section>
        <h2 className="rule-heading">
          {t('locations.title')} <span>{locations.length}</span>
        </h2>
        {locations.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('common.type')}</th>
                  <th>{t('locations.onMap')}</th>
                  {showOwner && <th>{t('locations.owner')}</th>}
                  <th className="table__actions">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {locations.map((l) => (
                  <tr key={l.id} className={l.id === selectedId ? 'is-selected' : ''}>
                    <td>
                      <button type="button" className="link-btn" onClick={() => setSelectedId(l.id)}>
                        {l.name}
                      </button>
                    </td>
                    <td>
                      <StatusBadge status={l.type} />
                    </td>
                    <td>{hasPosition(l) ? t('locations.placed') : <span className="text-warning">{t('locations.notPlaced')}</span>}</td>
                    {showOwner && <td>{l.owner_id ? `${t('order.customer')} #${l.owner_id}` : t('locations.network')}</td>}
                    <td className="table__actions">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(l)} aria-label={`${t('common.edit')}: ${l.name}`}>
                        {t('common.edit')}
                      </Button>
                      <Button size="sm" variant="ghost" className="btn--text-danger" onClick={() => setDeleting(l)} aria-label={`${t('common.delete')}: ${l.name}`}>
                        {t('common.delete')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title={t('locations.empty')} message={t('locations.emptyText')} />
        )}
      </section>

      {editing && (
        <Modal title={t('locations.edit')} onClose={() => setEditing(null)}>
          <LocationForm types={types.includes(editing.type) ? types : [...types, editing.type]} locations={locations} initialValues={editing} onSubmit={update} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title={t('locations.deleteTitle')}
          message={t('locations.deleteText', { name: deleting.name })}
          confirmLabel={t('common.delete')}
          onConfirm={remove}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}
