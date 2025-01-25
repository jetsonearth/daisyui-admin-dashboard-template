
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import enTranslation from './locales/en/translation.json';
import zhTranslation from './locales/zh/translation.json';

const resources = {
  en: {
    translation: enTranslation
  },
  zh: {
    translation: zhTranslation
  }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    defaultNS: 'translation',
    ns: ['translation'],
    debug: true,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false
    }
  });

// Add debug listeners
i18n.on('initialized', function(options) {
  console.log('i18next initialized:', options);
});

i18n.on('loaded', function(loaded) {
  console.log('i18next loaded:', loaded);
});

i18n.on('failedLoading', function(lng, ns, msg) {
  console.error('i18next failed loading:', {lng, ns, msg});
});

export default i18n;
// import i18n from 'i18next';
// import { initReactI18next } from 'react-i18next';
// import Backend from 'i18next-http-backend';
// import LanguageDetector from 'i18next-browser-languagedetector';

// i18n
//   .use(Backend)
//   .use(LanguageDetector)
//   .use(initReactI18next)
//   .init({
//     fallbackLng: 'en',
//     debug: process.env.NODE_ENV === 'development',
    
//     interpolation: {
//       escapeValue: false,
//     },
    
//     backend: {
//       loadPath: '/locales/{{lng}}/{{ns}}.json',
//     },
//   });

// export default i18n;
