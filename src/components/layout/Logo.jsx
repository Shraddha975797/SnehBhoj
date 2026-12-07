import { useTranslation } from 'react-i18next';

// Wordmark: a three-tier tiffin carrier beside the name.
export default function Logo({ withSubtitle = true }) {
  const { t } = useTranslation();
  return (
    <span className="wordmark">
      <svg className="wordmark__mark" width="26" height="34" viewBox="0 0 26 34" aria-hidden="true">
        <path d="M7 9V6a6 4 0 0 1 12 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M2 10h22v6.5H2zM2 18.2h22v6.5H2zM2 26.4h22V33H2z" fill="currentColor" />
      </svg>
      <span>
        <span className="wordmark__name">{t('brand.name')}</span>
        {withSubtitle && <span className="wordmark__sub">{t('brand.subtitle')}</span>}
      </span>
    </span>
  );
}
