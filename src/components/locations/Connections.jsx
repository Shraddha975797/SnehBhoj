import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useFormState from '../../hooks/useFormState';
import { validateConnection } from '../../utils/validators';
import { TRAVEL_MODES } from '../../utils/constants';
import { FormField } from '../forms/Fields';
import Button from '../common/Button';
import StatusBadge from '../common/StatusBadge';
import Modal, { ConfirmDialog } from '../common/Modal';
import { EmptyState, ErrorBanner } from '../common/Feedback';
import { useToast } from '../../contexts/ToastContext';
import { edgeApi } from '../../services/api';
import { errorText } from '../../services/api/client';

export function ConnectionForm({ locations, edges, initialValues, onSubmit, onCancel }) {
  const { t } = useTranslation();
  const editingId = initialValues?.id ?? null;
  const form = useFormState({
    initialValues: initialValues
      ? { from_id: String(initialValues.from_id), to_id: String(initialValues.to_id), time_min: String(initialValues.time_min), mode: initialValues.mode }
      : { from_id: '', to_id: '', time_min: '', mode: 'WALK' },
    validate: (values) => validateConnection(values, locations, edges, editingId),
    toPayload: (v) => ({ from_id: Number(v.from_id), to_id: Number(v.to_id), time_min: Number(v.time_min), mode: v.mode }),
    onSubmit,
    resetOnSuccess: !editingId,
  });
  const { values, errors, handleChange } = form;
  const places = locations.map((l) => ({ value: l.id, label: `${l.name} (${t(`status.${l.type}`)})` }));

  return (
    <form className="form connection-form" onSubmit={form.handleSubmit} noValidate>
      <ErrorBanner error={form.submitError} />
      <FormField label={t('edges.from')} name="from_id" as="select" options={places} value={values.from_id} onChange={handleChange} error={errors.from_id} />
      <FormField label={t('edges.to')} name="to_id" as="select" options={places} value={values.to_id} onChange={handleChange} error={errors.to_id} />
      <FormField label={t('edges.time')} name="time_min" type="number" min="1" value={values.time_min} onChange={handleChange} error={errors.time_min} />
      <FormField label={t('edges.mode')} name="mode" as="select" options={TRAVEL_MODES.map((m) => ({ value: m, label: t(`status.${m}`) }))} value={values.mode} onChange={handleChange} error={errors.mode} />
      <div className="form__actions">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" loading={form.saving} disabled={locations.length < 2}>
          {editingId ? t('common.save') : t('edges.add')}
        </Button>
      </div>
    </form>
  );
}

export function ConnectionTable({ locations, edges, onChanged }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const name = (id) => locations.find((l) => l.id === id)?.name ?? `#${id}`;

  const done = async (message) => {
    await onChanged();
    showToast(t(message));
  };
  const toggle = async (edge) => {
    try {
      await edgeApi.update(edge.id, { blocked: !edge.blocked });
      await done(edge.blocked ? 'edges.unblocked' : 'edges.blocked');
    } catch (error) {
      showToast(errorText(error, t), 'error');
    }
  };

  return (
    <section>
      <h2 className="rule-heading">
        {t('edges.title')} <span>{edges.length}</span>
      </h2>
      <p className="muted">{t('edges.note')}</p>
      {edges.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('edges.from')}</th>
                <th>{t('edges.to')}</th>
                <th>{t('edges.time')}</th>
                <th>{t('edges.mode')}</th>
                <th>{t('common.status')}</th>
                <th className="table__actions">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {edges.map((edge) => (
                <tr key={edge.id} className={edge.blocked ? 'is-blocked' : ''}>
                  <td>{name(edge.from_id)}</td>
                  <td>{name(edge.to_id)}</td>
                  <td>
                    {edge.time_min} {t('common.min')}
                  </td>
                  <td>
                    <StatusBadge status={edge.mode} />
                  </td>
                  <td>
                    <StatusBadge status={edge.blocked ? 'BLOCKED' : 'OPEN'} />
                  </td>
                  <td className="table__actions">
                    <Button size="sm" variant="ghost" onClick={() => toggle(edge)}>
                      {edge.blocked ? t('edges.unblock') : t('edges.block')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(edge)}>
                      {t('common.edit')}
                    </Button>
                    <Button size="sm" variant="ghost" className="btn--text-danger" onClick={() => setDeleting(edge)}>
                      {t('common.delete')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title={t('edges.empty')} message={t('edges.emptyText')} />
      )}
      {editing && (
        <Modal title={t('edges.edit')} onClose={() => setEditing(null)}>
          <ConnectionForm
            locations={locations}
            edges={edges}
            initialValues={editing}
            onCancel={() => setEditing(null)}
            onSubmit={async (data) => {
              await edgeApi.update(editing.id, data);
              setEditing(null);
              await done('edges.updated');
            }}
          />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title={t('edges.deleteTitle')}
          message={t('edges.deleteText', { from: name(deleting.from_id), to: name(deleting.to_id) })}
          confirmLabel={t('common.delete')}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            await edgeApi.remove(deleting.id);
            setDeleting(null);
            await done('edges.deleted');
          }}
        />
      )}
    </section>
  );
}
