import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import ru from './ru.json';

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      ru: { translation: ru },
    },
    lng: (typeof window !== 'undefined' && window.localStorage?.getItem('lang')) || 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });

if (typeof window !== 'undefined') {
  document.documentElement.lang = i18n.language;
  i18n.on('languageChanged', (lang) => {
    window.localStorage?.setItem('lang', lang);
    document.documentElement.lang = lang;
  });
}

export default i18n;
