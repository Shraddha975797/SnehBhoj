import { useTranslation } from 'react-i18next';
import Button from './Button';
import { errorText } from '../../services/api/client';

// Messages, empty, loading and error states used across every area.

export function Banner({ tone = 'info', title, children, action }) {
  return (
    <div className={`banner banner--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="banner__text">
        {title && <strong>{title}</strong>}
        {children && <span>{children}</span>}
      </div>
      {action}
    </div>
  );
}

export function ErrorBanner({ error, onRetry }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <Banner
      tone="error"
      action={
        onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )
      }
    >
      {errorText(error, t)}
    </Banner>
  );
}

export function EmptyState({ title, message, children }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {children && <div className="empty-state__actions">{children}</div>}
    </div>
  );
}

export function Loading({ message }) {
  const { t } = useTranslation();
  return (
    <div className="loading-state" role="status">
      <p className="loading-state__message">
        <span className="spinner" aria-hidden="true" />
        {message ?? t('common.loading')}
      </p>
      <div className="skeleton-rows" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton skeleton--row" />
        ))}
      </div>
    </div>
  );
}

// Renders loading / error, then the children once data is there.
export function Resource({ resource, children }) {
  if (resource.loading) return <Loading />;
  if (resource.error) return <ErrorBanner error={resource.error} onRetry={resource.retry} />;
  return children(resource.data);
}

export function Page({ title, lead, actions, children }) {
  return (
    <div className="wrap page">
      <div className="page__header">
        <div>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </div>
        {actions && <div className="page__actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Figures({ items }) {
  return (
    <dl className="figures">
      {items.map((item) => (
        <div key={item.label} className={`figures__item ${item.tone ? `figures__item--${item.tone}` : ''}`}>
          <dt>{item.label}</dt>
          <dd className="figures__value">{item.value}</dd>
          {item.note && <dd className="figures__note">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
