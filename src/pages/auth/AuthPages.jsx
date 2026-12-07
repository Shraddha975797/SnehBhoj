import { useEffect, useState, useRef } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SiteImage from '../../components/common/SiteImage';
import { FormField, PasswordField, PhoneField } from '../../components/forms/Fields';
import Button from '../../components/common/Button';
import { Banner, ErrorBanner, Loading } from '../../components/common/Feedback';
import { useAuth } from '../../contexts/AuthContext';
import useFormState from '../../hooks/useFormState';
import { authApi } from '../../services/api';
import { USE_MOCK } from '../../services/api/client';
import { LANGUAGES } from '../../i18n';
import { HOME_FOR_ROLE } from '../../utils/constants';
import { toE164, validateEmailOnly, validateLogin, validatePasswords, validateRegistration } from '../../utils/validators';

function AuthFrame({ title, lead, children }) {
  return (
    <div className="wrap auth">
      <div className="auth__form">
        <h1>{title}</h1>
        {lead && <p className="muted">{lead}</p>}
        {children}
      </div>
      <SiteImage slot="auth" className="auth__photo" />
    </div>
  );
}

// Where to go after signing in: the page originally asked for, if it belongs to this role.
function destination(user, from) {
  const home = HOME_FOR_ROLE[user.role];
  return from?.startsWith(home) ? from : home;
}

export function Login() {
  const { t } = useTranslation();
  const { user, login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [demoError, setDemoError] = useState(null);
  const form = useFormState({
    initialValues: { email: '', password: '', remember: false },
    validate: validateLogin,
    onSubmit: async (v) => {
      const next = await login(v.email.trim(), v.password, v.remember);
      navigate(destination(next, state?.from), { replace: true });
    },
  });
  const { values, errors, handleChange } = form;

  if (user && !form.saving) return <Navigate to={destination(user, state?.from)} replace />;

  const openDemo = async (role) => {
    setDemoError(null);
    try {
      const next = await demoLogin(role);
      navigate(destination(next, state?.from), { replace: true });
    } catch (error) {
      setDemoError(error);
    }
  };

  return (
    <AuthFrame title={t('auth.loginTitle')} lead={t('auth.loginLead')}>
      <form className="form" onSubmit={form.handleSubmit} noValidate>
        <ErrorBanner error={form.submitError} />
        {form.submitError?.code === 'EMAIL_NOT_VERIFIED' && (
          <Link className="text-link" to="/verify-email" state={{ email: values.email }}>
            {t('auth.verifyTitle')}
          </Link>
        )}
        <FormField label={t('common.email')} name="email" type="email" autoComplete="email" value={values.email} onChange={handleChange} error={errors.email} />
        <PasswordField label={t('auth.password')} name="password" autoComplete="current-password" value={values.password} onChange={handleChange} error={errors.password} />
        <div className="auth__row">
          <label className="check">
            <input type="checkbox" name="remember" checked={values.remember} onChange={handleChange} />
            {t('auth.remember')}
          </label>
          <Link to="/forgot-password">{t('auth.forgot')}</Link>
        </div>
        <Button type="submit" loading={form.saving}>
          {t('auth.loginButton')}
        </Button>
      </form>
      <p>
        {t('auth.noAccount')} <Link to="/register">{t('nav.register')}</Link>
      </p>
      {demoLogin && (
        <section className="demo-box">
          <h2>{t('demo.title')}</h2>
          <p className="muted">{t('demo.text')}</p>
          <ErrorBanner error={demoError} />
          <div className="demo-box__actions">
            {['customer', 'admin', 'collector'].map((role) => (
              <Button key={role} variant="secondary" size="sm" data-demo={role} onClick={() => openDemo(role)}>
                {t(`demo.${role}`)}
              </Button>
            ))}
          </div>
        </section>
      )}
    </AuthFrame>
  );
}

export function Register() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const form = useFormState({
    initialValues: {
      role: params.get('role') === 'collector' ? 'collector' : 'customer', // admin is never offered
      full_name: '', email: '', phone: '', password: '', confirm_password: '', language: i18n.language,
      address: '', area: '', city: 'Mumbai', delivery_notes: '', start_location_text: '', capacity: '', experience: '',
    },
    validate: validateRegistration,
    toPayload: ({ confirm_password, ...v }) => {
      const base = {
        role: v.role, full_name: v.full_name.trim(), email: v.email.trim(), phone: toE164(v.phone), password: v.password,
        language: v.language, address: v.address.trim(), area: v.area.trim(), city: v.city.trim(),
      };
      return v.role === 'collector'
        ? { ...base, start_location_text: v.start_location_text.trim(), capacity: Number(v.capacity), experience: v.experience.trim() }
        : { ...base, delivery_notes: v.delivery_notes.trim() };
    },
    onSubmit: async (data) => {
      await authApi.register(data);
      navigate('/verify-email', { state: { email: data.email, role: data.role, justRegistered: true } });
    },
  });
  const { values, errors, handleChange } = form;
  const field = (name, label, extra = {}) => <FormField label={label} name={name} value={values[name]} onChange={handleChange} error={errors[name]} {...extra} />;

  return (
    <AuthFrame title={t('auth.registerTitle')} lead={t('auth.registerLead')}>
      <form className="form" onSubmit={form.handleSubmit} noValidate>
        <ErrorBanner error={form.submitError} />
        <fieldset className="segmented">
          <legend>{t('auth.registerAs')}</legend>
          {['customer', 'collector'].map((role) => (
            <label key={role} className={values.role === role ? 'is-active' : ''}>
              <input type="radio" name="role" value={role} checked={values.role === role} onChange={handleChange} />
              {t(`auth.${role}`)}
            </label>
          ))}
        </fieldset>
        {field('full_name', t('auth.fullName'), { autoComplete: 'name' })}
        {field('email', t('common.email'), { type: 'email', autoComplete: 'email' })}
        <PhoneField label={t('common.phone')} value={values.phone} onChange={handleChange} error={errors.phone} />
        <div className="form__row">
          <PasswordField label={t('auth.password')} name="password" autoComplete="new-password" value={values.password} onChange={handleChange} error={errors.password} hint={t('auth.passwordHint')} />
          <PasswordField label={t('auth.confirmPassword')} name="confirm_password" autoComplete="new-password" value={values.confirm_password} onChange={handleChange} error={errors.confirm_password} />
        </div>
        {field('language', t('auth.preferredLanguage'), {
          as: 'select',
          options: LANGUAGES.map((l) => ({ value: l.code, label: l.label })),
          onChange: (e) => {
            handleChange(e);
            if (e.target.value) i18n.changeLanguage(e.target.value);
          },
        })}
        {field('address', t('auth.address'), { autoComplete: 'street-address' })}
        <div className="form__row">
          {field('area', t('auth.area'))}
          {field('city', t('auth.city'))}
        </div>
        {values.role === 'customer' ? (
          field('delivery_notes', t('auth.deliveryNotes'), { as: 'textarea', optional: true })
        ) : (
          <>
            <div className="form__row">
              {field('start_location_text', t('auth.startLocation'), { hint: t('auth.startHint') })}
              {field('capacity', t('auth.capacity'), { type: 'number', min: 1, hint: t('auth.capacityHint') })}
            </div>
            {field('experience', t('auth.experience'), { as: 'textarea', optional: true })}
          </>
        )}
        <Button type="submit" loading={form.saving}>
          {t('auth.registerButton')}
        </Button>
      </form>
      <p>
        {t('auth.haveAccount')} <Link to="/login">{t('nav.login')}</Link>
      </p>
    </AuthFrame>
  );
}

// Parameters the email link may carry, in the query string or the #fragment.
function linkParams() {
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return Object.fromEntries([...query, ...fragment]);
}
const TOKEN_KEYS = ['token', 'token_hash', 'code', 'access_token'];

export function VerifyEmail() {
  const { t } = useTranslation();
  const { state } = useLocation();
  const [params] = useState(linkParams);
  const hasToken = TOKEN_KEYS.some((k) => params[k]);
  const failedLink = params.error || params.error_code;
  // success is shown ONLY after the server confirms the token
  const [outcome, setOutcome] = useState(failedLink ? (params.error_code === 'otp_expired' ? 'expired' : 'failed') : hasToken ? 'checking' : 'pending');
  const [email, setEmail] = useState(state?.email ?? '');
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [emailError, setEmailError] = useState(null);

  // the link works only once, so it is sent only once (React runs effects twice in development)
  const sent = useRef(false);
  useEffect(() => {
    if (outcome !== 'checking' || sent.current) return;
    sent.current = true;
    authApi
      .verifyEmail(params)
      .then(() => setOutcome('verified'))
      .catch((err) => setOutcome(err.code === 'LINK_EXPIRED' ? 'expired' : 'failed'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const resend = async (event) => {
    event.preventDefault();
    setNotice(null);
    setError(null);
    const found = validateEmailOnly({ email }).email;
    setEmailError(found);
    if (found) return;
    try {
      await authApi.resendVerification(email.trim());
      setNotice(t('auth.resent'));
    } catch (err) {
      setError(err);
    }
  };

  return (
    <AuthFrame title={t('auth.verifyTitle')}>
      {outcome === 'checking' && <Loading message={t('auth.verifying')} />}
      {outcome === 'verified' && <Banner tone="success">{t('auth.verified')}</Banner>}
      {outcome === 'expired' && <Banner tone="warning">{t('auth.expired')}</Banner>}
      {outcome === 'failed' && <Banner tone="error">{t('auth.failed')}</Banner>}
      {outcome === 'pending' &&
        (USE_MOCK ? (
          <Banner tone="warning">{t('auth.verifyDemo')}</Banner>
        ) : (
          <Banner tone="info">{state?.justRegistered ? t('auth.verifySent', { email }) : t('auth.verifySentGeneric')}</Banner>
        ))}
      {state?.role === 'collector' && <p className="muted">{t('auth.verifyPendingCollector')}</p>}
      {['pending', 'expired', 'failed'].includes(outcome) && (
        <form className="form" onSubmit={resend} noValidate>
          {notice && <Banner tone="success">{notice}</Banner>}
          <ErrorBanner error={error} />
          <FormField label={t('common.email')} name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={emailError} />
          <Button type="submit" variant="secondary">
            {t('auth.resend')}
          </Button>
        </form>
      )}
      <Link className="text-link" to="/login">
        {t('auth.toLogin')}
      </Link>
    </AuthFrame>
  );
}

export function ForgotPassword() {
  const { t } = useTranslation();
  const [sentTo, setSentTo] = useState('');
  const form = useFormState({
    initialValues: { email: '' },
    validate: validateEmailOnly,
    onSubmit: async ({ email }) => {
      await authApi.forgotPassword(email.trim());
      setSentTo(email.trim());
    },
  });
  return (
    <AuthFrame title={t('auth.forgotTitle')} lead={t('auth.forgotLead')}>
      {sentTo ? (
        <Banner tone="success">{t('auth.forgotSent', { email: sentTo })}</Banner>
      ) : (
        <form className="form" onSubmit={form.handleSubmit} noValidate>
          {form.submitError?.code === 'DEMO_UNAVAILABLE' ? <Banner tone="warning">{t('auth.forgotDemo')}</Banner> : <ErrorBanner error={form.submitError} />}
          <FormField label={t('common.email')} name="email" type="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} />
          <Button type="submit" loading={form.saving}>
            {t('auth.sendReset')}
          </Button>
        </form>
      )}
      <Link className="text-link" to="/login">
        {t('auth.toLogin')}
      </Link>
    </AuthFrame>
  );
}

export function ResetPassword() {
  const { t } = useTranslation();
  const [params] = useState(linkParams);
  const [done, setDone] = useState(false);
  const hasToken = TOKEN_KEYS.some((k) => params[k]) && !params.error;
  const form = useFormState({
    initialValues: { password: '', confirm_password: '' },
    validate: (v) => validatePasswords(v),
    onSubmit: async ({ password }) => {
      await authApi.resetPassword({ ...params, password });
      setDone(true);
    },
  });
  return (
    <AuthFrame title={t('auth.resetTitle')}>
      {done ? (
        <Banner tone="success">{t('auth.resetDone')}</Banner>
      ) : !hasToken ? (
        <Banner tone="warning">{t('auth.resetNoLink')}</Banner>
      ) : (
        <form className="form" onSubmit={form.handleSubmit} noValidate>
          <ErrorBanner error={form.submitError} />
          <PasswordField label={t('auth.newPassword')} name="password" autoComplete="new-password" value={form.values.password} onChange={form.handleChange} error={form.errors.password} hint={t('auth.passwordHint')} />
          <PasswordField label={t('auth.confirmPassword')} name="confirm_password" autoComplete="new-password" value={form.values.confirm_password} onChange={form.handleChange} error={form.errors.confirm_password} />
          <Button type="submit" loading={form.saving}>
            {t('auth.resetButton')}
          </Button>
        </form>
      )}
      <Link className="text-link" to={done || hasToken ? '/login' : '/forgot-password'}>
        {done || hasToken ? t('auth.toLogin') : t('auth.forgot')}
      </Link>
    </AuthFrame>
  );
}

export function Unauthorized() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="wrap page">
      <h1>{t('auth.unauthorizedTitle')}</h1>
      <p>{t('auth.unauthorizedText')}</p>
      <p>
        <Link className="btn btn--primary btn--md" to={user ? HOME_FOR_ROLE[user.role] : '/login'}>
          {user ? t('common.myDashboard') : t('nav.login')}
        </Link>
      </p>
    </div>
  );
}
