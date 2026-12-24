import { useId, useState } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router'
import { AdminSessionProvider } from '../features/admin/AdminSessionProvider.jsx'
import {
  LoginScreen,
  MfaChallengeScreen,
  MfaEnrollScreen,
  SetPasswordScreen,
} from '../features/admin/AuthScreens.jsx'
import { menuForRole } from '../features/admin/admin-menu.js'
import {
  ADMIN_LOCALES,
  createAdminI18n,
  rememberAdminLocale,
  storedAdminLocale,
} from '../features/admin/i18n/admin-i18n.js'
import { useAdminSession } from '../features/admin/useAdminSession.js'
import '../features/admin/admin.css'

/**
 * Gabarit de l'espace /admin (§ 13.2), en français ou en créole (M7).
 * Garde de navigation : confort uniquement. La sécurité réelle est côté API
 * (guard JWT global, rôle et compte relus en base, MFA de l'Administrateur) :
 * aucune donnée n'est servie sans jeton valide, quoi que fasse le navigateur.
 */
export default function AdminLayout() {
  const [i18n] = useState(() => createAdminI18n(typeof window === 'undefined' ? undefined : storedAdminLocale()))
  return (
    <I18nextProvider i18n={i18n}>
      <AdminSessionProvider>
        <AdminShell />
      </AdminSessionProvider>
    </I18nextProvider>
  )
}

function LanguageChoice() {
  const { t, i18n } = useTranslation()
  return (
    <div className="admin-lang" role="group" aria-label={t('lang.label')}>
      {ADMIN_LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={i18n.language === locale}
          onClick={() => {
            i18n.changeLanguage(locale)
            rememberAdminLocale(locale)
          }}
        >
          {t(`lang.${locale}`)}
        </button>
      ))}
    </div>
  )
}

/**
 * Menu latéral. Sur petit écran (≤ 48rem), la liste est repliée derrière un
 * bouton « Menu » qui rappelle la page courante ; elle se replie à chaque
 * navigation. Sur grand écran, le bouton est masqué et la liste toujours visible.
 */
function AdminNav({ role }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [openedAt, setOpenedAt] = useState(pathname)
  // Navigation : la liste se replie (ajustement d'état pendant le rendu).
  if (openedAt !== pathname) {
    setOpenedAt(pathname)
    setOpen(false)
  }

  const items = menuForRole(role).map((item) => {
    const base = item.match ?? item.path
    const active = item.end ? pathname === item.path : pathname === base || pathname.startsWith(`${base}/`)
    return { ...item, active }
  })
  const current = items.find((item) => item.active)

  return (
    <nav className="admin-nav" aria-label={t('nav.label')} data-open={open}>
      <button
        type="button"
        className="admin-nav__toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="admin-nav__toggle-label">{t('nav.menu')}</span>
        {current && <span className="admin-nav__current">{t(`nav.${current.key}`)}</span>}
      </button>
      <ul id={listId}>
        {items.map((item) => (
          <li key={item.key}>
            <Link to={item.path} aria-current={item.active ? 'page' : undefined}>
              {t(`nav.${item.key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function SessionStep({ status }) {
  const { t } = useTranslation()
  const session = useAdminSession()
  switch (status) {
    case 'unconfigured':
      return (
        <section className="admin-auth" aria-labelledby="admin-unconfigured">
          <h1 id="admin-unconfigured">{t('unconfigured.title')}</h1>
          <p>{t('unconfigured.text')}</p>
        </section>
      )
    case 'error':
      return (
        <section className="admin-auth" aria-labelledby="admin-error" role="alert">
          <h1 id="admin-error">{t('error.title')}</h1>
          <p>{t('error.text')}</p>
          <button type="button" className="button-secondary" onClick={session.retry}>
            {t('error.retry')}
          </button>
        </section>
      )
    case 'password-setup':
      return <SetPasswordScreen />
    case 'mfa-challenge':
      return <MfaChallengeScreen />
    case 'mfa-enroll':
      return <MfaEnrollScreen />
    case 'anonymous':
      return <LoginScreen />
    default:
      return (
        <p className="admin-muted" role="status">
          {t('session.loading')}
        </p>
      )
  }
}

function AdminShell() {
  const { t, i18n } = useTranslation()
  const session = useAdminSession()
  const authenticated = session.status === 'authenticated' && session.profile
  const profile = session.profile

  return (
    <div className="admin-shell" lang={i18n.language}>
      <title>{`${t('app.title')} | PIWÈT SANTE AYITI`}</title>
      <meta name="robots" content="noindex, nofollow" />
      <a className="skip-link" href="#contenu">
        {t('app.skip')}
      </a>
      <header className="admin-header">
        <div className="container admin-header-inner">
          <strong>PIWÈT SANTE AYITI — {t('app.title')}</strong>
          <div className="admin-header-tools">
            <LanguageChoice />
            <Link to="/">{t('app.viewSite')}</Link>
            {authenticated && (
              <>
                <span className="admin-user">
                  {t('session.user', {
                    name: profile.displayName ?? t('account.noName'),
                    role: t(`roles.${profile.role}`),
                  })}
                </span>
                <button type="button" className="admin-logout" onClick={session.signOut}>
                  {t('session.logout')}
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      {authenticated ? (
        <div className="container admin-body">
          <AdminNav role={profile.role} />
          <main id="contenu" className="admin-main">
            <Outlet />
          </main>
        </div>
      ) : (
        <main id="contenu" className="container page">
          <SessionStep status={session.status} />
        </main>
      )}
    </div>
  )
}
