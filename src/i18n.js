import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en/translation.json';
import hi from './locales/hi/translation.json';

// English is the default and the fallback for any missing Hindi text.
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
];
const STORAGE_KEY = 'snehbhoj-language';

function savedLanguage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((l) => l.code === saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, hi: { translation: hi } },
  lng: savedLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes
});

const apply = (lng) => {
  document.documentElement.lang = lng;
  document.title = `${i18n.t('brand.name')} – ${i18n.t('brand.subtitle')}`;
};
apply(i18n.language);

i18n.on('languageChanged', (lng) => {
  apply(lng);
  try {
    window.localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    /* preference lasts until the tab is closed */
  }
});

export default i18n;
