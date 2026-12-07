import i18next from 'i18next';
import { initReactI18next } from 'react-i18next/initReactI18next';
import { fallbackLng, defaultNS } from './i18n.config';
import translation from './locales/en/translation.json';

// English only: the strings are bundled, so they are ready on the first render
// on the server and in the browser, without detecting or loading a language
i18next.use(initReactI18next).init({
  lng: fallbackLng,
  fallbackLng,
  supportedLngs: [fallbackLng],
  defaultNS,
  fallbackNS: defaultNS,
  resources: {
    [fallbackLng]: {
      [defaultNS]: translation,
    },
  },
  initAsync: false,
  showSupportNotice: false,
});

export default i18next;
