import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import useFormState from '../../hooks/useFormState';
import { validateLocation } from '../../utils/validators';
import { FormField } from '../forms/Fields';
import Button from '../common/Button';
import { ErrorBanner } from '../common/Feedback';
import PositionPicker from '../map/PositionPicker';

const asText = (value) => (value === null || value === undefined ? '' : String(value));

// The position is chosen on a map, never typed.
//   adding:  the page's large map passes `picked`
//   editing: a small map is shown inside the form
export default function LocationForm({ types, locations, initialValues, picked, onClearPick, onSubmit, onCancel }) {
  const { t } = useTranslation();
  const editingId = initialValues?.id ?? null;
  const form = useFormState({
    initialValues: initialValues
      ? { name: initialValues.name, type: initialValues.type, lat: asText(initialValues.lat), lng: asText(initialValues.lng) }
      : { name: '', type: types[0], lat: '', lng: '' },
    validate: (values) => validateLocation(values, locations, editingId),
    toPayload: (v) => ({ name: v.name.trim(), type: v.type, lat: Number(v.lat), lng: Number(v.lng) }),
    onSubmit,
    resetOnSuccess: !editingId,
  });
  const { values, errors, handleChange, setFields } = form;
  const position = values.lat !== '' && values.lng !== '' ? { lat: Number(values.lat), lng: Number(values.lng) } : null;
  const setPosition = ({ lat, lng }) => setFields({ lat: String(lat), lng: String(lng), position: undefined });

  useEffect(() => {
    if (editingId) return;
    setFields(picked ? { lat: String(picked.lat), lng: String(picked.lng), position: undefined } : { lat: '', lng: '' });
  }, [picked, editingId, setFields]);

  return (
    <form className="form location-form" onSubmit={form.handleSubmit} noValidate>
      <ErrorBanner error={form.submitError} />
      <FormField label={t('locations.name')} name="name" value={values.name} onChange={handleChange} error={errors.name} placeholder={t('locations.namePlaceholder')} />
      <FormField label={t('locations.type')} name="type" as="select" options={types.map((v) => ({ value: v, label: t(`status.${v}`) }))} value={values.type} onChange={handleChange} error={errors.type} />
      <div className={`field ${errors.position ? 'field--error' : ''}`}>
        <span className="field__label">{t('locations.position')}</span>
        {editingId && <PositionPicker value={position} onPick={setPosition} />}
        <div className={`position-status ${position ? 'is-set' : ''}`} aria-live="polite">
          <span>{position ? t('locations.chosen') : editingId ? t('locations.chooseSmall') : t('locations.chooseLarge')}</span>
          {position && !editingId && (
            <button type="button" className="link-btn" onClick={onClearPick}>
              {t('locations.clear')}
            </button>
          )}
        </div>
        {errors.position && <p className="field__error">{t(errors.position)}</p>}
      </div>
      <div className="form__actions">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={form.saving}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" loading={form.saving}>
          {editingId ? t('common.save') : t('locations.add')}
        </Button>
      </div>
    </form>
  );
}
