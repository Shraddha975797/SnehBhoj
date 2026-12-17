import { useTranslation } from 'react-i18next';

// Wordmark: the Snehbhoj tiffin-and-heart mark beside the name.
export default function Logo({ withSubtitle = true }) {
  const { t } = useTranslation();
  return (
    <span className="wordmark">
      <img className="wordmark__mark" src="/logo-mark.png" width="46" height="46" alt="" />
      <span>
        <span className="wordmark__name">{t('brand.name')}</span>
        {withSubtitle && <span className="wordmark__sub">{t('brand.subtitle')}</span>}
      </span>
    </span>
  );
}
