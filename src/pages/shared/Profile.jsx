import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner, ErrorBanner, Page } from '../../components/common/Feedback';
import { FormField, PhoneField } from '../../components/forms/Fields';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import useFormState from '../../hooks/useFormState';
import { authApi, profileApi } from '../../services/api';
import { errorText } from '../../services/api/client';
import { LANGUAGES } from '../../i18n';
import { normalizeIndianMobile, toE164, validateEmailOnly, validateProfile } from '../../utils/validators';

export default function Profile() {
  const { t, i18n } = useTranslation();
  const { user, updateUser, setUser } = useAuth();
  const { showToast } = useToast();
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState(null);
  const isCustomer = user.role === 'customer';

  const form = useFormState({
    initialValues: {
      full_name: user.full_name, phone: normalizeIndianMobile(user.phone) ?? '', address: user.address ?? '', area: user.area ?? '',
      city: user.city ?? '', delivery_notes: user.delivery_notes ?? '', language: i18n.language,
    },
    validate: validateProfile,
    toPayload: (v) => ({ ...v, phone: toE164(v.phone) }),
    onSubmit: async (data) => {
      await updateUser(data);
      await i18n.changeLanguage(data.language);
      showToast(t('profile.saved'));
    },
  });
  const { values, errors, handleChange } = form;
  const field = (name, label, extra) => <FormField label={label} name={name} value={values[name]} onChange={handleChange} error={errors[name]} {...extra} />;

  const run = async (action, success) => {
    setMessage(null);
    setError(null);
    try {
      await action();
      setMessage(t(success));
    } catch (err) {
      setError(err);
    }
  };

  const setAvailability = async (available) => {
    try {
      setUser(await profileApi.availability(available));
      showToast(t('profile.availabilitySaved'));
    } catch (err) {
      showToast(errorText(err, t), 'error');
    }
  };

  return (
    <Page title={t('profile.title')} lead={user.email}>
      <div className="desk desk--even">
        <section>
          <h2 className="rule-heading">{t('profile.personal')}</h2>
          <form className="form" onSubmit={form.handleSubmit} noValidate>
            <ErrorBanner error={form.submitError} />
            {field('full_name', t('auth.fullName'))}
            <PhoneField label={t('common.phone')} value={values.phone} onChange={handleChange} error={errors.phone} />
            {field('address', t('auth.address'))}
            <div className="form__row">
              {field('area', t('auth.area'))}
              {field('city', t('auth.city'))}
            </div>
            {isCustomer && field('delivery_notes', t('auth.deliveryNotes'), { as: 'textarea', optional: true })}
            {field('language', t('auth.preferredLanguage'), { as: 'select', options: LANGUAGES.map((l) => ({ value: l.code, label: l.label })) })}
            <div className="form__actions">
              <Button type="submit" loading={form.saving}>
                {t('profile.save')}
              </Button>
            </div>
          </form>
        </section>

        <div className="stack">
          {user.collector && (
            <section className="panel">
              <dl className="kv">
                <div>
                  <dt>{t('profile.approval')}</dt>
                  <dd>
                    <StatusBadge status={user.collector.approval_status} />
                  </dd>
                </div>
                <div>
                  <dt>{t('profile.capacity')}</dt>
                  <dd>{t('common.tiffins', { count: user.collector.capacity })}</dd>
                </div>
              </dl>
              {user.collector.approval_status === 'APPROVED' && (
                <label className="check">
                  <input type="checkbox" checked={user.collector.available} onChange={(e) => setAvailability(e.target.checked)} />
                  {t('profile.availability')}
                </label>
              )}
            </section>
          )}
          <section className="panel">
            <div className="panel__header">
              <h2>{t('profile.security')}</h2>
            </div>
            <div className="form">
              {message && <Banner tone="success">{message}</Banner>}
              <ErrorBanner error={error} />
              <Button variant="secondary" onClick={() => run(() => authApi.forgotPassword(user.email), 'profile.passwordSent')}>
                {t('profile.changePassword')}
              </Button>
              <FormField label={t('profile.newEmail')} name="new_email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} error={emailError} hint={t('profile.emailNote')} />
              <Button
                variant="secondary"
                onClick={() => {
                  const found = validateEmailOnly({ email: newEmail }).email;
                  setEmailError(found);
                  if (!found) run(() => authApi.changeEmail(newEmail.trim()), 'profile.emailRequested');
                }}
              >
                {t('profile.changeEmail')}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </Page>
  );
}
