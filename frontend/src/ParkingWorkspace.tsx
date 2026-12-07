import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import i18n from './i18n'

type SpaceCategory = 'standard' | 'vip' | 'accessible' | 'staff'
type SpaceStatus = 'available' | 'reserved' | 'occupied' | 'unavailable'
type ParkingSpace = { id: number; number: number; category: SpaceCategory; status: SpaceStatus; row_number: number; column_number: number; estimated_available_at: string | null; updated_at: string }
type Counts = Record<SpaceStatus, number>
type Account = { id: number; email: string; email_verified: boolean; first_name: string | null; last_name: string | null; card_number: string | null; vehicle_plate: string | null }
type Reservation = { id: number; space_id: number; space_number: number; vehicle_plate: string; start_at: string; end_at: string; status: 'reserved' | 'occupied' | 'completed' | 'cancelled' | 'expired'; estimated_price_gel: string; arrived_at: string | null; arrival_relation: 'early' | 'on_time' | 'late' | null; departed_at: string | null; actual_duration_minutes: number | null; refund_amount_gel: string | null; created_at: string }
type ScheduleBlock = { id: number; space_id: number; space_number: number; category: SpaceCategory; start_at: string; end_at: string; arrived_at: string | null; departed_at: string | null; arrival_relation: 'early' | 'on_time' | 'late' | null; status: 'reserved' | 'occupied' | 'completed'; is_mine: boolean }
type Quote = { duration_minutes: number; estimated_price_gel: string; standard_rate_gel: string; vip_rate_gel: string; peak_multiplier: string; peak_period: string; note: string }
type Tariffs = { standard_hourly_gel: number; vip_hourly_gel: number; peak_start_hour: number; peak_end_hour: number; peak_multiplier: number }
type ParkingData = { spaces: ParkingSpace[]; counts: Counts; tariffs: Tariffs; source: 'demo' }

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function nextStartValue() {
  const next = new Date(Date.now() + 15 * 60_000)
  next.setMinutes(Math.ceil(next.getMinutes() / 15) * 15, 0, 0)
  if (next.getHours() < 7) next.setHours(7, 0, 0, 0)
  return localDateTimeValue(next)
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' })
}

function parkingClock(value: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tbilisi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value))
  return { hour: Number(parts.find((part) => part.type === 'hour')?.value), minute: Number(parts.find((part) => part.type === 'minute')?.value) }
}

function LanguageButton() {
  const { t } = useTranslation()
  return <button className="utility-button language-button" onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'ka' : 'en')} aria-label={t('switchLanguage')}>{i18n.language === 'en' ? 'ქარ' : 'Eng'}</button>
}

export function ParkingWorkspace() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState<Account | null>(null)
  const [spaces, setSpaces] = useState<ParkingSpace[]>([])
  const [counts, setCounts] = useState<Counts>({ available: 0, occupied: 0, reserved: 0, unavailable: 0 })
  const [tariffs, setTariffs] = useState<Tariffs>({ standard_hourly_gel: 2, vip_hourly_gel: 4, peak_start_hour: 16, peak_end_hour: 20, peak_multiplier: 1.5 })
  const [schedule, setSchedule] = useState<ScheduleBlock[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [health, setHealth] = useState<'checking' | 'ready' | 'offline'>('checking')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [selectedId, setSelectedId] = useState(0)
  const [showBooking, setShowBooking] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem('cu-parking-theme') === 'dark')
  const page = location.pathname === '/profile' ? 'profile' : location.pathname === '/parking/spaces' ? 'spaces' : 'overview'

  const loadData = async () => {
    try {
      const [meResponse, healthResponse, spacesResponse, scheduleResponse, mineResponse] = await Promise.all([
        fetch('/api/auth/me', { credentials: 'include' }),
        fetch('/api/health'),
        fetch('/api/parking/spaces', { credentials: 'include' }),
        fetch('/api/parking/reservations/today', { credentials: 'include' }),
        fetch('/api/parking/reservations/mine', { credentials: 'include' }),
      ])
      if (meResponse.status === 401) { navigate('/login', { replace: true }); return }
      if (![healthResponse, spacesResponse, scheduleResponse, mineResponse].every((response) => response.ok)) throw new Error('Parking services unavailable')
      const [account, , parkingData, todayData, mineData] = await Promise.all([
        meResponse.json() as Promise<Account>,
        healthResponse.json(),
        spacesResponse.json() as Promise<ParkingData>,
        scheduleResponse.json() as Promise<ScheduleBlock[]>,
        mineResponse.json() as Promise<Reservation[]>,
      ])
      setUser(account)
      setSpaces(parkingData.spaces)
      setCounts(parkingData.counts)
      setTariffs(parkingData.tariffs)
      setSchedule(todayData)
      setReservations(mineData)
      setSelectedId((current) => current || parkingData.spaces[0]?.id || 0)
      setHealth('ready')
    } catch { setHealth('offline') }
  }

  useEffect(() => {
    void loadData()
    const refresh = window.setInterval(() => { void loadData() }, 30_000)
    return () => window.clearInterval(refresh)
  }, [])

  const toggleTheme = () => setDark((current) => {
    localStorage.setItem('cu-parking-theme', current ? 'light' : 'dark')
    return !current
  })
  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => undefined)
    navigate('/login', { replace: true })
  }
  const selected = spaces.find((space) => space.id === selectedId) ?? spaces[0]
  const filtered = spaces.filter((space) => {
    const matchesQuery = !query || String(space.number).includes(query.trim()) || t(space.category).toLowerCase().includes(query.trim().toLowerCase())
    return matchesQuery && (category === 'all' || space.category === category)
  })
  const activeReservation = reservations.find((reservation) => reservation.status === 'reserved' || reservation.status === 'occupied')
  const availableSpaces = useMemo(() => spaces.filter((space) => space.status === 'available'), [spaces])
  const closestSpaces = useMemo(() => [...availableSpaces].sort((a, b) => (Math.abs(5 - a.row_number) + Math.abs(3 - a.column_number)) - (Math.abs(5 - b.row_number) + Math.abs(3 - b.column_number))), [availableSpaces])
  const nextAvailable = useMemo(() => spaces.filter((space) => space.estimated_available_at && space.status !== 'available').sort((a, b) => Date.parse(a.estimated_available_at || '') - Date.parse(b.estimated_available_at || ''))[0], [spaces])

  const openBooking = (space?: ParkingSpace) => {
    const target = space ?? closestSpaces[0]
    if (!target) { setNotice(t('noSpacesAvailable')); return }
    setSelectedId(target.id)
    if (!user?.vehicle_plate) { setNotice(t('addVehicleBeforeBooking')); navigate('/profile'); return }
    if (activeReservation) { setNotice(t('activeReservationExists')); return }
    if (target.status !== 'available' && target.status !== 'reserved') { setNotice(t('selectAvailableSpace')); return }
    setNotice('')
    setShowBooking(true)
  }

  const runReservationAction = async (reservation: Reservation, action: 'arrive' | 'depart' | 'cancel') => {
    const refund = Date.now() <= Date.parse(reservation.created_at) + 5 * 60_000 ? reservation.estimated_price_gel : '0.00'
    const actionText = action === 'cancel' ? t('cancelReservationConfirm', { refund }) : action === 'arrive' ? t('arrivalConfirm') : t('departureConfirm')
    if (action === 'cancel' && !window.confirm(actionText)) return
    setBusy(true); setNotice('')
    try {
      const response = await fetch(`/api/parking/reservations/${reservation.id}/${action}`, { method: 'POST', credentials: 'include' })
      const result = await response.json()
      if (!response.ok) { setNotice(result.detail || t('networkError')); return }
      const message = action === 'arrive' ? t('arrivalSaved', { relation: t(result.arrival_relation) }) : action === 'depart' ? t('departureSaved', { minutes: result.actual_duration_minutes }) : t('reservationCancelled', { refund: result.refund_amount_gel })
      setNotice(message)
      await loadData()
    } catch { setNotice(t('networkError')) } finally { setBusy(false) }
  }

  return <div className={`dashboard ${dark ? 'theme-dark' : ''}`}>
    <aside className="sidebar">
      <Link to="/parking" className="institution-card" aria-label={t('home')}>
        <span className="university-mark" aria-hidden="true"><span>CU</span></span>
        <span><strong>{t('university')}</strong><small>{t('parkingPortal')}</small></span>
      </Link>
      <label className="side-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('search')} aria-label={t('searchSpaces')} /><kbd>K</kbd></label>
      <nav className="side-nav" aria-label={t('mainNavigation')}>
        <Link className={`nav-link ${page === 'overview' ? 'active' : ''}`} to="/parking"><span>⌂</span>{t('overview')}</Link>
        <Link className={`nav-link ${page === 'spaces' ? 'active' : ''}`} to="/parking/spaces"><span>▦</span>{t('parkingSpaces')}</Link>
        <Link className={`nav-link ${page === 'profile' ? 'active' : ''}`} to="/profile"><span>●</span>{t('myProfile')}</Link>
      </nav>
      <div className="sidebar-bottom">
        <div className="connection-state"><span className={`connection-dot ${health}`} /><span>{health === 'ready' ? t('servicesOnline') : health === 'offline' ? t('previewMode') : t('checkingServices')}</span></div>
        <button className="sidebar-signin" onClick={signOut}><span>↗</span>{t('signOut')}</button>
      </div>
    </aside>
    <main className="dashboard-main">
      <header className="dashboard-topbar">
        <div className="mobile-brand"><span className="university-mark small"><span>CU</span></span><strong>{t('parkingPortal')}</strong></div>
        <div className="topbar-spacer" />
        <span className="preview-pill"><span />{t('sampleData')}</span>
        <LanguageButton />
        <button className="utility-button theme-button" onClick={toggleTheme} aria-label={dark ? t('lightTheme') : t('darkTheme')}>{dark ? '☼' : '◐'}</button>
      </header>
      <nav className="mobile-nav" aria-label={t('mainNavigation')}>
        <Link to="/parking">{t('overview')}</Link><Link to="/parking/spaces">{t('parkingSpaces')}</Link><Link to="/profile">{t('myProfile')}</Link>
      </nav>
      <div className="page-content">
        <section className="page-heading">
          <div><p className="breadcrumb">{t('campusServices')} <span>/</span> {page === 'profile' ? t('myProfile') : t('parking')}</p><h1>{page === 'profile' ? t('myProfile') : page === 'spaces' ? t('parkingSpaces') : t('campusParking')}</h1><p className="heading-subtitle">{page === 'profile' ? t('profileSubtitle') : page === 'spaces' ? t('parkingSpacesSubtitle') : t('parkingSubtitle')}</p></div>
          {page !== 'profile' && <button type="button" className="primary-button" onClick={() => page === 'spaces' ? openBooking(selected) : navigate('/parking/spaces')}><span>＋</span>{page === 'spaces' ? t('makeReservation') : t('findASpace')}</button>}
        </section>
        {notice && <p className="action-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label={t('dismiss')}>×</button></p>}
        {page === 'profile' && user && <ProfilePanel user={user} onSaved={setUser} />}
        {page === 'overview' && <OverviewPanel counts={counts} spaces={spaces} closest={closestSpaces} nextAvailable={nextAvailable} activeReservation={activeReservation} tariffs={tariffs} t={t} busy={busy} onBook={openBooking} onAction={runReservationAction} />}
        {page === 'spaces' && <SpacesPanel spaces={spaces} counts={counts} filtered={filtered} selected={selected} query={query} setQuery={setQuery} category={category} setCategory={setCategory} onSelect={setSelectedId} onBook={openBooking} schedule={schedule} t={t} />}
        {health === 'offline' && <p className="action-notice error" role="alert">{t('parkingDataUnavailable')}</p>}
        <section className="privacy-note"><span className="privacy-icon">ⓘ</span><p><strong>{t('demoNoticeTitle')}</strong> {t('demoNotice')}</p></section>
        <footer className="dashboard-footer"><span>© {new Date().getFullYear()} · {t('university')}</span><span>{t('independentSystem')}</span></footer>
      </div>
    </main>
    {showBooking && selected && <ReservationDialog spaces={spaces.filter((space) => space.status === 'available' || space.status === 'reserved')} initialSpace={selected} t={t} onClose={() => setShowBooking(false)} onCreated={async () => { setShowBooking(false); setNotice(t('reservationCreated')); await loadData() }} />}
  </div>
}

function OverviewPanel({ counts, spaces, closest, nextAvailable, activeReservation, tariffs, t, busy, onBook, onAction }: {
  counts: Counts; spaces: ParkingSpace[]; closest: ParkingSpace[]; nextAvailable?: ParkingSpace; activeReservation?: Reservation; tariffs: Tariffs;
  t: (key: string, options?: Record<string, unknown>) => string; busy: boolean;
  onBook: (space?: ParkingSpace) => void; onAction: (reservation: Reservation, action: 'arrive' | 'depart' | 'cancel') => void;
}) {
  return <>
    <section className="stats-grid" aria-label={t('parkingOverview')}>
      <StatCard icon="▦" tone="green" label={t('availableSpaces')} count={counts.available} total={spaces.length} note={t('readyToReserve')} />
      <StatCard icon="◉" tone="slate" label={t('occupied')} count={counts.occupied} total={spaces.length} note={t('currentlyInUse')} />
      <StatCard icon="◷" tone="blue" label={t('reserved')} count={counts.reserved} total={spaces.length} note={t('upcomingArrivals')} />
      <article className="stat-card lot-card"><div className="stat-label"><span className="stat-icon amber">⌖</span>{t('campusLot')}</div><strong>{t('mainCampus')}</strong><span className="stat-note">{t('operatingHours')}: 07:00–00:00</span></article>
    </section>
    <section className="overview-grid">
      <article className="content-panel overview-recommendations">
        <div className="panel-heading"><div><div className="panel-title-line"><span className="section-icon">⌖</span><h2>{t('parkingAtAGlance')}</h2></div><p>{t('closestSpacesHint')}</p></div><Link className="text-link" to="/parking/spaces">{t('viewAllSpaces')} →</Link></div>
        <div className="recommendation-columns">
          <div><span className="field-label">{t('closestAvailable')}</span>{closest.slice(0, 3).map((space) => <button className="recommendation-row" key={space.id} onClick={() => onBook(space)}><span className="mini-space available">{String(space.number).padStart(2, '0')}</span><span><strong>{t('spaceNumber', { number: space.number })}</strong><small>{t(space.category)} · {t('available')}</small></span><span className="row-arrow">→</span></button>)}{closest.length === 0 && <p className="empty-search">{t('noSpacesAvailable')}</p>}</div>
          <div className="next-space-card"><span className="field-label">{t('nextAvailable')}</span>{nextAvailable?.estimated_available_at ? <><strong>{t('spaceNumber', { number: nextAvailable.number })}</strong><p>{t(nextAvailable.category)}</p><span className="next-time">{formatTime(nextAvailable.estimated_available_at)}</span></> : <p>{t('noEstimatedRelease')}</p>}</div>
        </div>
      </article>
      <article className="content-panel operations-panel">
        <div className="panel-heading compact"><div><div className="panel-title-line"><span className="section-icon">◷</span><h2>{t('myParkingOperations')}</h2></div><p>{t('todaySchedule')}</p></div></div>
        {activeReservation ? <div className="active-reservation-card"><div className="reservation-head"><strong>{t('spaceNumber', { number: activeReservation.space_number })}</strong><span className={`status-badge ${activeReservation.status}`}>{t(activeReservation.status)}</span></div><p>{formatTime(activeReservation.start_at)}–{formatTime(activeReservation.end_at)} · {activeReservation.estimated_price_gel} GEL</p>{activeReservation.arrival_relation && <small>{t('arrival')}: {t(activeReservation.arrival_relation)}</small>}<div className="reservation-actions">{activeReservation.status === 'reserved' && <><button className="primary-button small-button" disabled={busy} onClick={() => onAction(activeReservation, 'arrive')}>{t('recordArrival')}</button><button className="secondary-button" disabled={busy} onClick={() => onAction(activeReservation, 'cancel')}>{t('cancelReservation')}</button></>}{activeReservation.status === 'occupied' && <button className="primary-button small-button" disabled={busy} onClick={() => onAction(activeReservation, 'depart')}>{t('recordDeparture')}</button>}</div></div> : <><p className="empty-search">{t('noActiveReservation')}</p><Link to="/parking/spaces" className="primary-button small-button">{t('findASpace')} →</Link></>}
      </article>
    </section>
    <section className="content-panel overview-tariff">
      <div className="panel-heading compact"><div><div className="panel-title-line"><span className="section-icon">₾</span><h2>{t('hourlyTariffs')}</h2></div><p>{t('tariffHint')}</p></div><span className="sample-tag">{t('demoTariff')}</span></div>
      <div className="tariff-row"><span>{t('standard')} / {t('accessible')} / {t('staff')}</span><strong>{tariffs.standard_hourly_gel.toFixed(2)} GEL / {t('hour')}</strong><span>{String(tariffs.peak_start_hour).padStart(2, '0')}:00–{String(tariffs.peak_end_hour).padStart(2, '0')}:00 × {tariffs.peak_multiplier}</span><span>{t('vip')}</span><strong>{tariffs.vip_hourly_gel.toFixed(2)} GEL / {t('hour')}</strong></div>
    </section>
  </>
}

function StatCard({ icon, tone, label, count, total, note }: { icon: string; tone: string; label: string; count: number; total: number; note: string }) {
  return <article className="stat-card"><div className="stat-label"><span className={`stat-icon ${tone}`}>{icon}</span>{label}</div><strong>{count}<small> / {total}</small></strong><span className="stat-note">{note}</span></article>
}

function SpacesPanel({ spaces, counts, filtered, selected, query, setQuery, category, setCategory, onSelect, onBook, schedule, t }: {
  spaces: ParkingSpace[]; counts: Counts; filtered: ParkingSpace[]; selected?: ParkingSpace; query: string; setQuery: (value: string) => void;
  category: string; setCategory: (value: string) => void; onSelect: (id: number) => void; onBook: (space?: ParkingSpace) => void;
  schedule: ScheduleBlock[]; t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return <>
    <section className="stats-grid compact-stats"><StatCard icon="▦" tone="green" label={t('availableSpaces')} count={counts.available} total={spaces.length} note={t('readyToReserve')} /><StatCard icon="◉" tone="slate" label={t('occupied')} count={counts.occupied} total={spaces.length} note={t('currentlyInUse')} /><StatCard icon="◷" tone="blue" label={t('reserved')} count={counts.reserved} total={spaces.length} note={t('upcomingArrivals')} /><StatCard icon="!" tone="amber" label={t('unavailable')} count={counts.unavailable} total={spaces.length} note={t('temporarilyClosed')} /></section>
    <section className="content-panel lot-panel">
      <div className="panel-heading"><div><div className="panel-title-line"><span className="section-icon">▦</span><h2>{t('parkingLayout')}</h2></div><p>{t('layoutHint')}</p></div><span className="sample-tag">{t('illustrativeOnly')}</span></div>
      <div className="legend" aria-label={t('statusLegend')}>{(['available', 'occupied', 'reserved', 'unavailable'] as SpaceStatus[]).map((status) => <span key={status}><i className={`legend-dot ${status}`} />{t(status)}</span>)}</div>
      <div className="lot-scene"><div className="lot-edge-label">{t('campusBuilding')}</div><div className="lot-grid" aria-label={t('parkingSpaces')}>
        {filtered.filter((space) => space.number <= 10).map((space) => <SpaceTile key={space.id} space={space} selected={selected?.id === space.id} onSelect={() => onSelect(space.id)} />)}
        <div className="driving-aisle"><span>←</span><span>{t('drivingAisle')}</span><span>→</span></div>
        {filtered.filter((space) => space.number > 10).map((space) => <SpaceTile key={space.id} space={space} selected={selected?.id === space.id} onSelect={() => onSelect(space.id)} />)}
      </div><div className="gate-path"><span className="gate-line" /><span className="gate-icon">↕</span><strong>{t('sharedEntryExit')}</strong><span className="gate-line" /></div></div>
      {filtered.length === 0 && <p className="empty-search">{t('noSpacesFound')}</p>}
      <div className="panel-footer"><span>{t('showingSpaces', { count: filtered.length })}</span><span>{t('sampleDataDisclaimer')}</span></div>
    </section>
    <section className="below-grid">
      <article className="content-panel filters-panel"><div className="panel-heading compact"><div><div className="panel-title-line"><span className="section-icon">⌕</span><h2>{t('findASpace')}</h2></div><p>{t('filterByCategory')}</p></div></div><label className="field-label" htmlFor="space-search">{t('spaceOrCategory')}</label><div className="search-field"><span>⌕</span><input id="space-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchPlaceholder')} /><button onClick={() => setQuery('')} aria-label={t('clearSearch')}>×</button></div><div className="category-filters">{['all', 'standard', 'vip', 'accessible', 'staff'].map((item) => <button key={item} className={category === item ? 'filter-chip selected' : 'filter-chip'} onClick={() => setCategory(item)}>{t(item === 'all' ? 'allSpaces' : item)}</button>)}</div></article>
      <article className="content-panel selected-panel">{selected ? <><div className="panel-heading compact"><div><div className="panel-title-line"><span className="section-icon">⌖</span><h2>{t('spaceDetails')}</h2></div><p>{t('selectedSpace')}</p></div><span className={`status-badge ${selected.status}`}>{t(selected.status)}</span></div><div className="space-detail"><div className={`detail-number ${selected.category} ${selected.status}`}>{String(selected.number).padStart(2, '0')}</div><div><strong>{t('spaceNumber', { number: selected.number })}</strong><p>{t(selected.category)} · {t(selected.status)}</p>{selected.estimated_available_at && <small>{t('estimatedRelease')}: {formatTime(selected.estimated_available_at)}</small>}</div></div><div className="selected-actions"><button type="button" className="primary-button full-button" disabled={selected.status !== 'available'} onClick={() => onBook(selected)}>{selected.status === 'available' ? t('reserveThisSpace') : t('reservationUnavailable')} <span>→</span></button></div></> : <p className="empty-search">{t('parkingDataUnavailable')}</p>}</article>
    </section>
    <DailySchedule spaces={spaces} blocks={schedule} t={t} />
  </>
}

function SpaceTile({ space, selected, onSelect }: { space: ParkingSpace; selected: boolean; onSelect: () => void }) {
  const { t } = useTranslation()
  return <button type="button" className={`space-tile ${space.status} ${space.category} ${selected ? 'selected' : ''}`} onClick={onSelect} aria-pressed={selected} aria-label={`${t('spaceNumber', { number: space.number })}, ${t(space.category)}, ${t(space.status)}`}>
    <span className="tile-number">{String(space.number).padStart(2, '0')}</span><span className="tile-symbol" aria-hidden="true">{space.status === 'occupied' ? '▰' : space.category === 'accessible' ? '♿' : space.category === 'vip' ? '★' : space.category === 'staff' ? 'S' : 'P'}</span><span className="tile-category">{t(`${space.category}Short`)}</span>
  </button>
}

function DailySchedule({ spaces, blocks, t }: { spaces: ParkingSpace[]; blocks: ScheduleBlock[]; t: (key: string, options?: Record<string, unknown>) => string }) {
  const hours = Array.from({ length: 17 }, (_, index) => index + 7)
  return <section className="content-panel daily-schedule">
    <div className="panel-heading"><div><div className="panel-title-line"><span className="section-icon">◷</span><h2>{t('daySchedule')}</h2></div><p>{t('dayScheduleHint')}</p></div><span className="sample-tag">{t('todayOnly')}</span></div>
    <div className="schedule-legend"><span><i className="legend-dot reserved" />{t('reserved')}</span><span><i className="legend-dot occupied" />{t('occupied')}</span><span>{blocks.length} {t('scheduledBlocks')}</span></div>
    <div className="schedule-scroll"><div className="schedule-board">
      <div className="schedule-axis"><strong>{t('space')}</strong><div className="schedule-hours">{hours.map((hour) => <span key={hour}>{String(hour).padStart(2, '0')}:00</span>)}<span>00:00</span></div></div>
      {spaces.map((space) => <div className="schedule-row" key={space.id}><div className="schedule-space"><strong>#{String(space.number).padStart(2, '0')}</strong><small>{t(space.category)}</small></div><div className="schedule-track">{blocks.filter((block) => block.space_id === space.id).map((block) => {
        const start = new Date(block.start_at); const end = new Date(block.end_at)
        const startClock = parkingClock(block.start_at); const endClock = parkingClock(block.end_at)
        const startMinutes = startClock.hour * 60 + startClock.minute - 420
        const endMinutes = endClock.hour * 60 + endClock.minute - 420 + (end.getTime() > start.getTime() && endClock.hour === 0 ? 1440 : 0)
        const left = Math.max(0, Math.min(1020, startMinutes)) / 1020 * 100
        const width = Math.max(1, Math.min(1020, endMinutes) - Math.max(0, startMinutes)) / 1020 * 100
        const actual = block.arrived_at ? ` · ${t('actualArrival')}: ${formatTime(block.arrived_at)}${block.arrival_relation ? ` (${t(block.arrival_relation)})` : ''}${block.departed_at ? ` · ${t('actualDeparture')}: ${formatTime(block.departed_at)}` : ''}` : ''
        return <span key={block.id} className={`schedule-block ${block.status} ${block.is_mine ? 'mine' : ''}`} style={{ left: `${left}%`, width: `${width}%` }} title={`${t('spaceNumber', { number: block.space_number })} ${formatTime(block.start_at)}–${formatTime(block.end_at)}${actual}`}>{t(block.status)} · {formatTime(block.start_at)}–{formatTime(block.end_at)}</span>
      })}</div></div>)}
    </div></div>
    {blocks.length === 0 && <p className="schedule-empty">{t('noReservationsToday')}</p>}
  </section>
}

function ProfilePanel({ user, onSaved }: { user: Account; onSaved: (user: Account) => void }) {
  const { t } = useTranslation()
  const [firstName, setFirstName] = useState(user.first_name ?? '')
  const [lastName, setLastName] = useState(user.last_name ?? '')
  const [cardNumber, setCardNumber] = useState(user.card_number ?? '')
  const [vehiclePlate, setVehiclePlate] = useState(user.vehicle_plate ?? '')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/auth/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ first_name: firstName, last_name: lastName, card_number: cardNumber || null, vehicle_plate: vehiclePlate || null }) })
      const result = await response.json()
      if (!response.ok) { setNotice(result.detail || t('networkError')); return }
      onSaved(result as Account); setNotice(t('profileSaved'))
    } catch { setNotice(t('networkError')) } finally { setBusy(false) }
  }
  return <section className="content-panel profile-panel"><div className="panel-heading"><div><div className="panel-title-line"><span className="section-icon">●</span><h2>{t('personalInformation')}</h2></div><p>{t('profileSubtitle')}</p></div></div><form className="profile-form" onSubmit={submit}>
    <label className="auth-field"><span>{t('firstName')}</span><input autoComplete="given-name" required maxLength={80} value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
    <label className="auth-field"><span>{t('lastName')}</span><input autoComplete="family-name" required maxLength={80} value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
    <label className="auth-field"><span>{t('cardNumber')}</span><input maxLength={64} value={cardNumber} onChange={(event) => setCardNumber(event.target.value)} /></label>
    <label className="auth-field"><span>{t('vehiclePlate')}</span><input autoComplete="off" maxLength={24} value={vehiclePlate} onChange={(event) => setVehiclePlate(event.target.value)} placeholder={t('platePlaceholder')} /></label>
    <label className="auth-field"><span>{t('email')}</span><input type="email" value={user.email} readOnly disabled /></label>
    {notice && <p className="auth-notice" role="status">{notice}</p>}<button className="primary-button" disabled={busy}>{busy ? t('saving') : t('saveProfile')}</button>
  </form></section>
}

function ReservationDialog({ spaces, initialSpace, t, onClose, onCreated }: { spaces: ParkingSpace[]; initialSpace: ParkingSpace; t: (key: string, options?: Record<string, unknown>) => string; onClose: () => void; onCreated: () => void | Promise<void> }) {
  const [spaceId, setSpaceId] = useState(initialSpace.id)
  const [startAt, setStartAt] = useState(nextStartValue)
  const [endAt, setEndAt] = useState(() => { const date = new Date(nextStartValue()); date.setHours(date.getHours() + 1); return localDateTimeValue(date) })
  const [quote, setQuote] = useState<Quote | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const selectedSpace = spaces.find((space) => space.id === spaceId)
  useEffect(() => {
    if (!selectedSpace || !startAt || !endAt || new Date(endAt) <= new Date(startAt)) { setQuote(null); return }
    setBusy(true)
    const timer = window.setTimeout(() => {
      fetch('/api/parking/reservations/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ space_id: spaceId, start_at: new Date(startAt).toISOString(), end_at: new Date(endAt).toISOString() }) })
        .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.detail || t('quoteUnavailable')); setQuote(body as Quote); setNotice('') })
        .catch((error: Error) => { setQuote(null); setNotice(error.message) })
        .finally(() => setBusy(false))
    }, 220)
    return () => window.clearTimeout(timer)
  }, [spaceId, startAt, endAt, selectedSpace, t])
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSubmitting(true); setNotice('')
    try {
      const response = await fetch('/api/parking/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ space_id: spaceId, start_at: new Date(startAt).toISOString(), end_at: new Date(endAt).toISOString() }) })
      const body = await response.json()
      if (!response.ok) { setNotice(body.detail || t('networkError')); return }
      await onCreated()
    } catch { setNotice(t('networkError')) } finally { setSubmitting(false) }
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-title"><div className="modal-heading"><div><p className="breadcrumb">{t('todayOnly')}</p><h2 id="booking-title">{t('makeReservation')}</h2></div><button className="modal-close" type="button" onClick={onClose} aria-label={t('close')}>×</button></div>
    <form onSubmit={submit}>
      <label className="auth-field"><span>{t('selectedParkingSpace')}</span><select value={spaceId} onChange={(event) => setSpaceId(Number(event.target.value))}>{spaces.map((space) => <option key={space.id} value={space.id}>#{String(space.number).padStart(2, '0')} · {t(space.category)}</option>)}</select></label>
      <div className="booking-time-grid"><label className="auth-field"><span>{t('startTime')}</span><input type="datetime-local" min={nextStartValue()} value={startAt} onChange={(event) => { setStartAt(event.target.value); const nextEnd = new Date(event.target.value); nextEnd.setHours(nextEnd.getHours() + 1); setEndAt(localDateTimeValue(nextEnd)) }} required /></label><label className="auth-field"><span>{t('endTime')}</span><input type="datetime-local" min={startAt ? localDateTimeValue(new Date(new Date(startAt).getTime() + 60 * 60_000)) : undefined} value={endAt} onChange={(event) => setEndAt(event.target.value)} required /></label></div>
      <div className="quote-card"><strong>{t('estimatedTotal')}</strong><span>{busy ? t('calculating') : quote ? `${Number(quote.estimated_price_gel).toFixed(2)} GEL` : '—'}</span><small>{quote ? `${(quote.duration_minutes / 60).toFixed(1)} ${t('hours')} · ${t('peakHours')} ${quote.peak_period} × ${quote.peak_multiplier}` : t('tariffHint')}</small></div>
      <p className="booking-disclaimer">{t('simulatedNoPayment')}</p>
      {notice && <p className="auth-notice" role="alert">{notice}</p>}
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>{t('cancel')}</button><button className="primary-button" disabled={submitting || busy || !quote}>{submitting ? t('saving') : t('confirmReservation')}</button></div>
    </form>
  </section></div>
}
