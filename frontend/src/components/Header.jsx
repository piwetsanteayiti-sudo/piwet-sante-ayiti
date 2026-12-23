import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import logo360 from '../assets/piwet-sante-ayiti-logo-360.webp'
import logo720 from '../assets/piwet-sante-ayiti-logo-720.webp'
import { localizedPath } from '../config/site.js'
import { LanguageSwitcher } from './LanguageSwitcher.jsx'
import { MainNav } from './MainNav.jsx'
import { staticNavigation } from './navigation.js'
import { SearchForm, SearchIcon } from './search/SearchForm.jsx'
import './search/search.css'
import { SocialLinks } from './SocialLinks.jsx'
import { T } from '../i18n/T.jsx'
import './Header.css'

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

function ContactCta({ locale }) {
  return (
    <Link to={localizedPath(locale, 'contact')} className="button-cta header-cta">
      <MailIcon />
      <T k="header.contactCta" />
    </Link>
  )
}

/**
 * En-tête (§ 4.3, maquette p. 1, WF-01 et WF-02).
 *
 * Ordinateur (≥ 1024 px) : bande blanche (logo, signature, réseaux sociaux,
 * langues, champ de recherche, « Nous contacter ») puis bande verte du menu
 * principal, chacune sur une ligne ; entre 1024 et 1279 px, la signature est
 * masquée et les dernières rubriques passent dans « Plus ».
 *
 * Mobile et tablette (< 1024 px) : logo, loupe, hamburger. La loupe ouvre le
 * champ de recherche sous l'en-tête ; le hamburger ouvre l'accordéon des
 * rubriques, le sélecteur de langue et le bouton de contact.
 */
export function Header({ locale, navigation, socialLinks }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const menuId = useId()
  const searchId = useId()
  const searchInput = useRef(null)
  const searchToggle = useRef(null)
  const menuToggle = useRef(null)
  const items = navigation ?? staticNavigation(t)

  // Le menu mobile et la recherche se referment à chaque changement de page.
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setMenuOpen(false)
    setSearchOpen(false)
  }

  // Échap referme la recherche (le focus revient à la loupe), puis le menu mobile.
  useEffect(() => {
    if (!menuOpen && !searchOpen) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (searchOpen) {
        setSearchOpen(false)
        searchToggle.current?.focus()
      } else {
        setMenuOpen(false)
        menuToggle.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen, searchOpen])

  // À l'ouverture, le focus va dans le champ de recherche.
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus()
  }, [searchOpen])

  return (
    <header className="site-header">
      <a className="skip-link" href="#contenu">
        <T k="header.skipToContent" />
      </a>

      <div className="header-bar">
        <div className="container header-bar-inner">
          <Link to={localizedPath(locale)} className="header-logo" aria-label={t('header.homeLink')}>
            <img
              src={logo360}
              srcSet={`${logo360} 360w, ${logo720} 720w`}
              sizes="(max-width: 1279px) 180px, 225px"
              width="360"
              height="160"
              alt={t('header.logoAlt')}
              fetchPriority="high"
            />
          </Link>

          <p className="header-signature">
            <T k="header.signature" />
          </p>

          <div className="header-tools">
            <SocialLinks links={socialLinks} />
            <LanguageSwitcher locale={locale} />
            <SearchForm
              locale={locale}
              className="search-form header-search-form"
              placeholder={t('header.searchPlaceholder')}
              iconSubmit
            />
            <ContactCta locale={locale} />
          </div>

          <button
            ref={searchToggle}
            type="button"
            className="header-icon-button search-toggle"
            aria-expanded={searchOpen}
            aria-controls={searchId}
            onClick={() => {
              setSearchOpen((open) => !open)
              setMenuOpen(false)
            }}
          >
            <SearchIcon />
            <span className="visually-hidden">{searchOpen ? t('header.searchClose') : t('header.search')}</span>
          </button>

          <button
            type="button"
            ref={menuToggle}
            className="header-icon-button menu-toggle"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => {
              setMenuOpen((open) => !open)
              setSearchOpen(false)
            }}
          >
            <span className="menu-toggle-bars" aria-hidden="true" />
            <span className="visually-hidden">{menuOpen ? t('header.menuClose') : t('header.menuOpen')}</span>
          </button>
        </div>

        <div id={searchId} className="header-search-panel" hidden={!searchOpen}>
          <div className="container">
            <SearchForm
              locale={locale}
              inputRef={searchInput}
              className="search-form header-search-form"
              placeholder={t('header.searchPlaceholder')}
              onSearch={() => setSearchOpen(false)}
            />
          </div>
        </div>
      </div>

      <div id={menuId} className={`header-nav ${menuOpen ? 'is-open' : ''}`}>
        <div className="container header-nav-inner">
          <MainNav items={items} locale={locale} />
          {menuOpen && (
            <div className="header-menu-extras">
              <LanguageSwitcher locale={locale} className="language-switcher--menu" />
              <ContactCta locale={locale} />
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
