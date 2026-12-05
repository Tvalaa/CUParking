import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import i18n from './i18n'

type SpaceCategory = 'standard' | 'vip' | 'accessible' | 'staff'
type SpaceStatus = 'available' | 'reserved' | 'occupied' | 'unavailable'
type ParkingSpace = { number: number; category: SpaceCategory; status: SpaceStatus }
type Health = { status: string; database: string }

const spaces: ParkingSpace[] = Array.from({ length: 25 }, (_, index) => ({
  number: index + 1,
  category: index < 15 ? 'standard' : index < 19 ? 'vip' : index < 22 ? 'accessible' : 'staff',
  status: (['available', 'occupied', 'available', 'reserved', 'available', 'occupied', 'available', 'available', 'unavailable', 'available', 'reserved', 'available', 'occupied', 'available', 'available', 'available', 'occupied', 'available', 'reserved', 'available', 'available', 'occupied', 'available', 'available', 'available'] as SpaceStatus[])[index],
}))

function LanguageButton() {
  const { t } = useTranslation()
  return <button className="utility-button language-button" onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'ka' : 'en')} aria-label={t('switchLanguage')}>{i18n.language === 'en' ? 'ქარ' : 'Eng'}</button>
}

function ParkingPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [health, setHealth] = useState<'checking' | 'ready' | 'offline'>('checking')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [selected, setSelected] = useState<ParkingSpace>(spaces[0])
  const [dark, setDark] = useState(() => localStorage.getItem('cu-parking-theme') === 'dark')

  useEffect(() => {
    fetch('/api/health')
      .then((response) => { if (!response.ok) throw new Error('API unavailable'); return response.json() as Promise<Health> })
      .then(() => setHealth('ready'))
      .catch(() => setHealth('offline'))
  }, [])

  const toggleTheme = () => setDark((current) => {
    localStorage.setItem('cu-parking-theme', current ? 'light' : 'dark')
    return !current
  })
  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => undefined)
    navigate('/login', { replace: true })
  }
  const filtered = spaces.filter((space) => {
    const queryMatch = !query || String(space.number).includes(query.trim()) || t(space.category).toLowerCase().includes(query.trim().toLowerCase())
    return queryMatch && (category === 'all' || space.category === category)
  })
  const available = spaces.filter((space) => space.status === 'available').length
  const occupied = spaces.filter((space) => space.status === 'occupied').length
  const reserved = spaces.filter((space) => space.status === 'reserved').length

  return (
    <div className={`dashboard ${dark ? 'theme-dark' : ''}`}>
      <aside className="sidebar">
        <Link to="/" className="institution-card" aria-label={t('home')}>
          <span className="university-mark" aria-hidden="true"><span>CU</span></span>
          <span><strong>{t('university')}</strong><small>{t('parkingPortal')}</small></span>
        </Link>
        <label className="side-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('search')} aria-label={t('searchSpaces')} /><kbd>K</kbd></label>
        <nav className="side-nav" aria-label={t('mainNavigation')}>
          <a className="nav-link active" href="#overview"><span>⌂</span>{t('overview')}</a>
          <a className="nav-link" href="#spaces"><span>▦</span>{t('parkingSpaces')}</a>
          <a className="nav-link" href="#availability"><span>◷</span>{t('availability')}</a>
          <a className="nav-link" href="#about"><span>ⓘ</span>{t('howItWorks')}</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-state"><span className={`connection-dot ${health}`} /><span>{health === 'ready' ? t('servicesOnline') : health === 'offline' ? t('previewMode') : t('checkingServices')}</span></div>
          <button className="sidebar-signin" onClick={signOut}><span>↗</span>{t('signOut')}</button>
        </div>
      </aside>

      <main className="dashboard-main" id="overview">
        <header className="dashboard-topbar">
          <div className="mobile-brand"><span className="university-mark small"><span>CU</span></span><strong>{t('parkingPortal')}</strong></div>
          <div className="topbar-spacer" />
          <span className="preview-pill"><span />{t('sampleData')}</span>
          <LanguageButton />
          <button className="utility-button theme-button" onClick={toggleTheme} aria-label={dark ? t('lightTheme') : t('darkTheme')}>{dark ? '☼' : '◐'}</button>
          <button type="button" className="top-signin signout-button" onClick={signOut}>{t('signOut')}</button>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div><p className="breadcrumb">{t('campusServices')} <span>/</span> {t('parking')}</p><h1>{t('campusParking')}</h1><p className="heading-subtitle">{t('parkingSubtitle')}</p></div>
            <Link to="/parking" className="primary-button"><span>＋</span>{t('makeReservation')}</Link>
          </section>

          <section className="stats-grid" id="availability" aria-label={t('parkingOverview')}>
            <article className="stat-card"><div className="stat-label"><span className="stat-icon green">▦</span>{t('availableSpaces')}</div><strong>{available}<small> / 25</small></strong><span className="stat-note">{t('readyToReserve')}</span></article>
            <article className="stat-card"><div className="stat-label"><span className="stat-icon slate">◉</span>{t('occupied')}</div><strong>{occupied}<small> / 25</small></strong><span className="stat-note">{t('currentlyInUse')}</span></article>
            <article className="stat-card"><div className="stat-label"><span className="stat-icon blue">◷</span>{t('reserved')}</div><strong>{reserved}<small> / 25</small></strong><span className="stat-note">{t('upcomingArrivals')}</span></article>
            <article className="stat-card lot-card"><div className="stat-label"><span className="stat-icon amber">⌖</span>{t('campusLot')}</div><strong>{t('mainCampus')}</strong><span className="stat-note">{t('operatingHours')}: 07:00–00:00</span></article>
          </section>

          <section className="content-panel lot-panel" id="spaces">
            <div className="panel-heading">
              <div><div className="panel-title-line"><span className="section-icon">▦</span><h2>{t('liveParkingLayout')}</h2></div><p>{t('layoutHint')}</p></div>
              <span className="sample-tag">{t('illustrativeOnly')}</span>
            </div>
            <div className="legend" aria-label={t('statusLegend')}>
              {(['available', 'occupied', 'reserved', 'unavailable'] as SpaceStatus[]).map((status) => <span key={status}><i className={`legend-dot ${status}`} />{t(status)}</span>)}
            </div>
            <div className="lot-scene">
              <div className="lot-edge-label">{t('campusBuilding')}</div>
              <div className="lot-grid" aria-label={t('parkingSpaces')}>
                {filtered.filter((space) => space.number <= 10).map((space) => <SpaceTile key={space.number} space={space} selected={selected.number === space.number} onSelect={setSelected} />)}
                <div className="driving-aisle"><span>←</span><span>{t('drivingAisle')}</span><span>→</span></div>
                {filtered.filter((space) => space.number > 10).map((space) => <SpaceTile key={space.number} space={space} selected={selected.number === space.number} onSelect={setSelected} />)}
              </div>
              <div className="gate-path"><span className="gate-line" /><span className="gate-icon">↕</span><strong>{t('sharedEntryExit')}</strong><span className="gate-line" /></div>
            </div>
            {filtered.length === 0 && <p className="empty-search">{t('noSpacesFound')}</p>}
            <div className="panel-footer"><span>{t('showingSpaces', { count: filtered.length })}</span><span>{t('sampleDataDisclaimer')}</span></div>
          </section>

          <section className="below-grid">
            <article className="content-panel filters-panel">
              <div className="panel-heading compact"><div><div className="panel-title-line"><span className="section-icon">⌕</span><h2>{t('findASpace')}</h2></div><p>{t('filterByCategory')}</p></div></div>
              <label className="field-label" htmlFor="space-search">{t('spaceOrCategory')}</label>
              <div className="search-field"><span>⌕</span><input id="space-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchPlaceholder')} /><button onClick={() => setQuery('')} aria-label={t('clearSearch')}>×</button></div>
              <div className="category-filters">{['all', 'standard', 'vip', 'accessible', 'staff'].map((item) => <button key={item} className={category === item ? 'filter-chip selected' : 'filter-chip'} onClick={() => setCategory(item)}>{t(item === 'all' ? 'allSpaces' : item)}</button>)}</div>
            </article>
            <article className="content-panel selected-panel">
              <div className="panel-heading compact"><div><div className="panel-title-line"><span className="section-icon">⌖</span><h2>{t('spaceDetails')}</h2></div><p>{t('selectedSpace')}</p></div><span className={`status-badge ${selected.status}`}>{t(selected.status)}</span></div>
              <div className="space-detail"><div className={`detail-number ${selected.category}`}>{String(selected.number).padStart(2, '0')}</div><div><strong>{t('spaceNumber', { number: selected.number })}</strong><p>{t(selected.category)} · {selected.status === 'available' ? t('canBeReserved') : t('reservationUnavailable')}</p></div></div>
              <div className="selected-actions"><Link to="/parking" className="primary-button full-button">{t('signInToReserve')} <span>→</span></Link></div>
            </article>
          </section>

          <section className="privacy-note" id="about"><span className="privacy-icon">ⓘ</span><p><strong>{t('demoNoticeTitle')}</strong> {t('demoNotice')}</p></section>
          <footer className="dashboard-footer"><span>© {new Date().getFullYear()} · {t('university')}</span><span>{t('independentSystem')}</span></footer>
        </div>
      </main>
    </div>
  )
}

function SpaceTile({ space, selected, onSelect }: { space: ParkingSpace; selected: boolean; onSelect: (space: ParkingSpace) => void }) {
  const { t } = useTranslation()
  return <button type="button" className={`space-tile ${space.status} ${space.category} ${selected ? 'selected' : ''}`} onClick={() => onSelect(space)} aria-pressed={selected} aria-label={`${t('spaceNumber', { number: space.number })}, ${t(space.category)}, ${t(space.status)}`}>
    <span className="tile-number">{String(space.number).padStart(2, '0')}</span><span className="tile-symbol" aria-hidden="true">{space.status === 'occupied' ? '▰' : space.category === 'accessible' ? '♿' : space.category === 'vip' ? '★' : space.category === 'staff' ? 'S' : 'P'}</span><span className="tile-category">{t(`${space.category}Short`)}</span>
  </button>
}

function AuthPage() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const mode = location.pathname === '/register' ? 'register' : location.pathname === '/forgot-password' ? 'forgot' : 'login'
  const register = mode === 'register'
  const forgot = mode === 'forgot'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [localLink, setLocalLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setLocalLink('')
    try {
      const endpoint = register ? '/api/auth/register' : forgot ? '/api/auth/password/forgot' : '/api/auth/login'
      const payload = forgot ? { email } : { email, password }
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) {
        setNotice(response.status === 401 ? t('loginFailed') : result.detail || t('networkError'))
        return
      }
      if (!register && !forgot) {
        navigate('/parking', { replace: true })
        return
      }
      setNotice(register ? t('registrationSent') : t('forgotSent'))
      if (register || forgot) {
        const mailbox = await fetch('/api/dev/mail/latest', { headers: { 'X-Dev-Mail-For': email }, credentials: 'include' })
        if (mailbox.ok) {
          const localMessage = await mailbox.json() as { link: string }
          setLocalLink(localMessage.link)
          setNotice(register ? t('registrationLocalSent') : t('forgotLocalSent'))
        }
      }
    } catch {
      setNotice(t('networkError'))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-page">
    <header className="auth-topbar"><Link to="/login" className="auth-back">← <span>{t('backToParking')}</span></Link><LanguageButton /></header>
    <div className="auth-card-wrap">
      <section className="auth-card">
        <div className="auth-card-head"><Link to="/login" className="university-mark auth-mark" aria-label={t('home')}><span>CU</span></Link><button className="auth-lang" onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'ka' : 'en')}>{i18n.language === 'en' ? 'ქარ' : 'Eng'}</button></div>
        <p className="auth-eyebrow">{t('university')}</p><h1>{forgot ? t('forgotPassword') : register ? t('createYourAccount') : t('welcomeBack')}</h1><p className="auth-subtitle">{forgot ? t('forgotPassword') : register ? t('registerSubtitle') : t('loginSubtitle')}</p>
        {!forgot && <div className="auth-tabs"><button className={!register ? 'active' : ''} onClick={() => navigate('/login')}>{t('signIn')}</button><button className={register ? 'active' : ''} onClick={() => navigate('/register')}>{t('register')}</button></div>}
        <form onSubmit={handleSubmit}>
          <label className="auth-field"><span>{t('universityEmail')}</span><input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@gmail.com" /></label>
          {!forgot && <label className="auth-field"><span>{t('password')}</span><span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 12 : 1} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={register ? t('passwordRequirement') : '••••••••••••'} /><button type="button" onClick={() => setShowPassword((current) => !current)}>{showPassword ? t('hide') : t('show')}</button></span></label>}
          {mode === 'login' && <div className="forgot-row"><Link to="/forgot-password">{t('forgotPassword')}</Link></div>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          {localLink && <p className="auth-notice local-mail"><a href={localLink}>{register ? t('localMailLink') : t('localResetLink')}</a></p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('checking') : forgot ? t('forgotPassword') : register ? t('createAccount') : t('signIn')}</button>
        </form>
        {register && <details className="policy-details"><summary>{t('privacyStatementTitle')}</summary><p>{t('privacyStatementBody')}</p></details>}
        {forgot && <p className="forgot-back"><Link to="/login">{t('signIn')}</Link></p>}
      </section>
    </div>
  </main>
}

function VerificationPage() {
  const { t } = useTranslation()
  const [search] = useSearchParams()
  const token = search.get('token') || ''
  const [message, setMessage] = useState(t('checking'))
  useEffect(() => {
    if (!token) { setMessage(t('networkError')); return }
    fetch('/api/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (response) => { const body = await response.json(); setMessage(response.ok ? t('verificationComplete') : body.detail || t('networkError')) })
      .catch(() => setMessage(t('networkError')))
  }, [token, t])
  return <main className="auth-page"><div className="auth-card-wrap"><section className="auth-card"><div className="auth-card-head"><span className="university-mark auth-mark"><span>CU</span></span><LanguageButton /></div><p className="auth-eyebrow">{t('university')}</p><h1>{t('verificationComplete')}</h1><p className="auth-notice" role="status">{message}</p><Link className="auth-submit auth-link-button" to="/login">{t('signIn')}</Link></section></div></main>
}

function PasswordResetPage() {
  const { t } = useTranslation()
  const [search] = useSearchParams()
  const token = search.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setNotice('')
    if (password !== confirmPassword) { setNotice(t('passwordsDiffer')); return }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/password/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) })
      const body = await response.json()
      setNotice(response.ok ? t('resetComplete') : body.detail || t('networkError'))
    } catch { setNotice(t('networkError')) } finally { setBusy(false) }
  }
  return <main className="auth-page"><div className="auth-card-wrap"><section className="auth-card"><div className="auth-card-head"><span className="university-mark auth-mark"><span>CU</span></span><LanguageButton /></div><p className="auth-eyebrow">{t('university')}</p><h1>{t('resetPasswordTitle')}</h1><form onSubmit={submit}><label className="auth-field"><span>{t('password')}</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></label><label className="auth-field"><span>{t('confirmPassword')}</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>{notice && <p className="auth-notice" role="status">{notice}</p>}<button className="auth-submit" disabled={busy || !token}>{busy ? t('checking') : t('resetPasswordTitle')}</button></form><p className="forgot-back"><Link to="/login">{t('signIn')}</Link></p></section></div></main>
}

function ProtectedParking() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' }).then((response) => {
      if (!response.ok) navigate('/login', { replace: true })
      else setReady(true)
    }).catch(() => navigate('/login', { replace: true }))
  }, [navigate])
  return ready ? <ParkingPage /> : <main className="auth-page"><div className="auth-card-wrap">{t('accountLoading')}</div></main>
}

export default function App() {
  const location = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  return <Routes>
    <Route path="/" element={<Navigate to="/register" replace />} />
    <Route path="/register" element={<AuthPage />} />
    <Route path="/login" element={<AuthPage />} />
    <Route path="/forgot-password" element={<AuthPage />} />
    <Route path="/verify" element={<VerificationPage />} />
    <Route path="/password/reset" element={<PasswordResetPage />} />
    <Route path="/parking" element={<ProtectedParking />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
}
