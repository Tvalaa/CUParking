import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: { welcome: 'Parking, made simpler.', description: 'A university parking management system foundation.', apiReady: 'Application API is ready', apiUnavailable: 'Application API is unavailable', checking: 'Checking application services…', database: 'Database', phaseOne: 'Core services are running.' } },
    ka: { translation: { welcome: 'პარკირება უფრო მარტივად.', description: 'უნივერსიტეტის პარკირების მართვის სისტემის საფუძველი.', apiReady: 'აპლიკაციის API მზად არის', apiUnavailable: 'აპლიკაციის API მიუწვდომელია', checking: 'სერვისების შემოწმება…', database: 'მონაცემთა ბაზა', phaseOne: 'ძირითადი სერვისები მუშაობს.' } },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
