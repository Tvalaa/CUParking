import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from './i18n'

type Health = { status: string; database: string }

export default function App() {
  const { t } = useTranslation()
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    fetch('/api/health')
      .then((response) => {
        if (!response.ok) throw new Error('API unavailable')
        return response.json() as Promise<Health>
      })
      .then(setHealth)
      .catch(() => setError(true))
  }, [])

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="CU Parking home">
          <span className="brand-mark">P</span>
          <span>CU Parking</span>
        </a>
        <button className="language" onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'ka' : 'en')}>
          {i18n.language === 'en' ? 'ქართული' : 'English'}
        </button>
      </header>
      <section className="welcome">
        <p className="eyebrow">CAUCASUS UNIVERSITY</p>
        <h1>{t('welcome')}</h1>
        <p className="intro">{t('description')}</p>
        <div className="status-card" role="status">
          <span className={`status-dot ${health ? 'ready' : ''}`} />
          <div>
            <strong>{error ? t('apiUnavailable') : health ? t('apiReady') : t('checking')}</strong>
            <p>{health ? `${t('database')}: ${health.database}` : t('phaseOne')}</p>
          </div>
        </div>
      </section>
      <footer>Phase 1 · Application foundation</footer>
    </main>
  )
}
