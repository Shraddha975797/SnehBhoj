import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// Labelled inputs. `error` is a translation key, or [key, values].
function useErrorText(error) {
  const { t } = useTranslation();
  if (!error) return null;
  return Array.isArray(error) ? t(error[0], error[1]) : t(error);
}

function Frame({ label, name, error, hint, optional, children }) {
  const { t } = useTranslation();
  const message = useErrorText(error);
  return (
    <div className={`field ${message ? 'field--error' : ''}`}>
      <label htmlFor={`f-${name}`}>
        {label}
        {optional && <span className="field__optional"> ({t('common.optional')})</span>}
      </label>
      {children}
      {message ? <p className="field__error">{message}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}

export function FormField({ label, name, as = 'input', options = [], placeholder, error, hint, optional, ...rest }) {
  const { t } = useTranslation();
  const props = { id: `f-${name}`, name, 'aria-invalid': Boolean(error), ...rest };
  return (
    <Frame label={label} name={name} error={error} hint={hint} optional={optional}>
      {as === 'select' ? (
        <select {...props}>
          <option value="">{placeholder ?? t('common.select')}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : as === 'textarea' ? (
        <textarea rows={3} placeholder={placeholder} {...props} />
      ) : (
        <input placeholder={placeholder} {...props} />
      )}
    </Frame>
  );
}

export function PasswordField({ label, name, error, hint, ...rest }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Frame label={label} name={name} error={error} hint={hint}>
      <div className="field__group">
        <input id={`f-${name}`} name={name} type={visible ? 'text' : 'password'} aria-invalid={Boolean(error)} {...rest} />
        <button type="button" className="field__addon" onClick={() => setVisible((v) => !v)} aria-pressed={visible}>
          {visible ? t('auth.hide') : t('auth.show')}
        </button>
      </div>
    </Frame>
  );
}

// Indian mobile numbers only: the +91 prefix is fixed.
export function PhoneField({ label, name = 'phone', error, ...rest }) {
  const { t } = useTranslation();
  return (
    <Frame label={label} name={name} error={error} hint={t('auth.phoneHint')}>
      <div className="field__group">
        <span className="field__addon" aria-hidden="true">
          +91
        </span>
        <input id={`f-${name}`} name={name} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={16} aria-invalid={Boolean(error)} {...rest} />
      </div>
    </Frame>
  );
}
