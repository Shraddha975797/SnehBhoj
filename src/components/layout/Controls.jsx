import { useTranslation } from 'react-i18next';
import Icon from '../common/Icon';
import useTheme from '../../hooks/useTheme';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { LANGUAGES } from '../../i18n';
import { errorText, USE_MOCK } from '../../services/api/client';

// Switching language also saves it to the signed-in user's profile.
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();

  const choose = async (code) => {
    await i18n.changeLanguage(code);
    if (user) updateUser({ language: code }).catch((error) => showToast(errorText(error, i18n.t), 'error'));
  };

  return (
    <div className="lang" role="group" aria-label={t('common.language')}>
      {LANGUAGES.map((l) => (
        <button key={l.code} type="button" lang={l.code} className={i18n.language === l.code ? 'is-active' : ''} aria-pressed={i18n.language === l.code} onClick={() => choose(l.code)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle() {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const label = t(theme === 'dark' ? 'common.lightMode' : 'common.darkMode');
  return (
    <button type="button" className="icon-btn theme-toggle" onClick={toggleTheme} aria-label={label} title={label}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
    </button>
  );
}

export function DemoNotice() {
  const { t } = useTranslation();
  return USE_MOCK ? <p className="demo-notice">{t('demo.banner')}</p> : null;
}
