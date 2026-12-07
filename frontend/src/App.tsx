import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import i18n from './i18n'
import { ParkingWorkspace } from './ParkingWorkspace'

function LanguageButton() {
  const { t } = useTranslation()
  return <button className="utility-button language-button" onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'ka' : 'en')} aria-label={t('switchLanguage')}>{i18n.language === 'en' ? 'ქარ' : 'Eng'}</button>
}

function ParkingPage() {
  return <ParkingWorkspace />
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
  const [localCode, setLocalCode] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [verificationPending, setVerificationPending] = useState(false)
  const [verificationDone, setVerificationDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setLocalLink('')
    setLocalCode('')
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
      if (register) setVerificationPending(true)
      if (register || forgot) {
        const mailbox = await fetch('/api/dev/mail/latest', { headers: { 'X-Dev-Mail-For': email }, credentials: 'include' })
        if (mailbox.ok) {
          const localMessage = await mailbox.json() as { link?: string; code?: string }
          if (register && localMessage.code) {
            setLocalCode(localMessage.code)
            setNotice(t('registrationLocalSent'))
          } else if (forgot && localMessage.link) {
            setLocalLink(localMessage.link)
            setNotice(t('forgotLocalSent'))
          }
        }
      }
    } catch {
      setNotice(t('networkError'))
    } finally {
      setBusy(false)
    }
  }

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/auth/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: verificationCode }),
      })
      const result = await response.json()
      if (!response.ok) {
        setNotice(result.detail || t('verificationFailed'))
        return
      }
      setVerificationPending(false)
      setVerificationDone(true)
      setLocalCode('')
      setNotice(t('verificationComplete'))
    } catch { setNotice(t('networkError')) } finally { setBusy(false) }
  }

  const resendCode = async () => {
    setBusy(true)
    setNotice('')
    setVerificationCode('')
    setLocalCode('')
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ email, password }),
      })
      const result = await response.json()
      if (!response.ok) { setNotice(result.detail || t('networkError')); return }
      setNotice(t('registrationSent'))
      const mailbox = await fetch('/api/dev/mail/latest', { headers: { 'X-Dev-Mail-For': email }, credentials: 'include' })
      if (mailbox.ok) {
        const localMessage = await mailbox.json() as { code?: string }
        if (localMessage.code) { setLocalCode(localMessage.code); setNotice(t('registrationLocalSent')) }
      }
    } catch { setNotice(t('networkError')) } finally { setBusy(false) }
  }

  return <main className="auth-page">
    <header className="auth-topbar"><Link to="/login" className="auth-back">← <span>{t('backToParking')}</span></Link><LanguageButton /></header>
    <div className="auth-card-wrap">
      <section className="auth-card">
        <div className="auth-card-head"><Link to="/login" className="university-mark auth-mark" aria-label={t('home')}><span>CU</span></Link><button className="auth-lang" onClick={() => i18n.changeLanguage(i18n.language === 'en' ? 'ka' : 'en')}>{i18n.language === 'en' ? 'ქარ' : 'Eng'}</button></div>
        <p className="auth-eyebrow">{t('university')}</p><h1>{verificationDone ? t('verificationComplete') : verificationPending ? t('verifyEmailTitle') : forgot ? t('forgotPassword') : register ? t('createYourAccount') : t('welcomeBack')}</h1><p className="auth-subtitle">{verificationPending ? t('verificationCodeSentTo', { email }) : forgot ? t('forgotPassword') : register ? t('registerSubtitle') : t('loginSubtitle')}</p>
        {!forgot && !verificationPending && !verificationDone && <div className="auth-tabs"><button className={!register ? 'active' : ''} onClick={() => navigate('/login')}>{t('signIn')}</button><button className={register ? 'active' : ''} onClick={() => navigate('/register')}>{t('register')}</button></div>}
        {verificationPending ? <form onSubmit={verifyCode}>
          <label className="auth-field"><span>{t('verificationCode')}</span><input className="verification-code-input" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required minLength={6} maxLength={6} value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" /></label>
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          {localCode && <p className="auth-notice local-mail"><span>{t('localVerificationCode')}: </span><strong>{localCode}</strong></p>}
          <button className="auth-submit" type="submit" disabled={busy || verificationCode.length !== 6}>{busy ? t('checking') : t('verifyEmail')}</button>
          <button className="auth-secondary" type="button" onClick={resendCode} disabled={busy}>{t('resendCode')}</button>
          <p className="forgot-back"><button className="auth-link-button-text" type="button" onClick={() => { setVerificationPending(false); setLocalCode(''); setNotice('') }}>{t('changeEmailOrPassword')}</button></p>
          <p className="forgot-back"><Link to="/login" onClick={() => { setVerificationPending(false); setNotice('') }}>{t('signIn')}</Link></p>
        </form> : verificationDone ? <><p className="auth-notice" role="status">{notice || t('verificationComplete')}</p><Link className="auth-submit auth-link-button" to="/login" onClick={() => { setVerificationDone(false); setNotice('') }}>{t('signIn')}</Link></> : <form onSubmit={handleSubmit}>
          <label className="auth-field"><span>{t('universityEmail')}</span><input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@gmail.com" /></label>
          {!forgot && <label className="auth-field"><span>{t('password')}</span><span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 12 : 1} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={register ? t('passwordRequirement') : '••••••••••••'} /><button type="button" onClick={() => setShowPassword((current) => !current)}>{showPassword ? t('hide') : t('show')}</button></span></label>}
          {mode === 'login' && <div className="forgot-row"><Link to="/forgot-password">{t('forgotPassword')}</Link></div>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          {localLink && <p className="auth-notice local-mail"><a href={localLink}>{t('localResetLink')}</a></p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('checking') : forgot ? t('forgotPassword') : register ? t('createAccount') : t('signIn')}</button>
        </form>}
        {register && <details className="policy-details"><summary>{t('privacyStatementTitle')}</summary><p>{t('privacyStatementBody')}</p></details>}
        {forgot && <p className="forgot-back"><Link to="/login">{t('signIn')}</Link></p>}
      </section>
    </div>
  </main>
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
    <Route path="/verify" element={<Navigate to="/register" replace />} />
    <Route path="/password/reset" element={<PasswordResetPage />} />
    <Route path="/parking" element={<ProtectedParking />} />
    <Route path="/parking/spaces" element={<ProtectedParking />} />
    <Route path="/profile" element={<ProtectedParking />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
}
