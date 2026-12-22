import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import logo360 from '../assets/piwet-sante-ayiti-logo-360.webp'
import logo720 from '../assets/piwet-sante-ayiti-logo-720.webp'
import { localizedPath } from '../config/site.js'
import { LanguageSwitcher } from './LanguageSwitcher.jsx'
import { navigationHref, staticNavigation } from './navigation.js'
import { SearchForm } from './search/SearchForm.jsx'
import './search/search.css'
import { SocialLinks } from './SocialLinks.jsx'
import { T } from '../i18n/T.jsx'
import './Header.css'

function NavItems({ items, locale }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.route ?? item.label}>
          {item.route ? (
            <NavLink to={navigationHref(locale, item.route)} end={item.route === '/'}>
              <span lang={item.locale && item.locale !== locale ? item.locale : undefined}>
                {item.label}
              </span>
            </NavLink>
          ) : (
            <span className="nav-group">{item.label}</span>
          )}
          {item.children?.length > 0 && <NavItems items={item.children} locale={locale} />}
        </li>
      ))}
    </ul>
  )
}

/**
 * En-tête (§ 4.3) : logo (nom, signature et slogan inclus dans l'image),
 * réseaux sociaux, sélecteur de langue, recherche globale (M6), bouton de
 * contact ; menu hamburger sous 1024 px. La recherche s'ouvre par la loupe
 * au-delà de 1024 px ; dans le menu mobile, le champ est affiché directement.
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

      <div className="header-top">
        <div className="container header-top-inner">
          <SocialLinks links={socialLinks} />
          <LanguageSwitcher locale={locale} />
        </div>
      </div>

      <div className="container header-main">
        <Link to={localizedPath(locale)} className="header-logo" aria-label={t('header.homeLink')}>
          <img
            src={logo360}
            srcSet={`${logo360} 360w, ${logo720} 720w`}
            sizes="(max-width: 767px) 180px, 225px"
            width="360"
            height="160"
            alt={t('header.logoAlt')}
            fetchPriority="high"
          />
        </Link>

        <button
          type="button"
          className="menu-toggle"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="menu-toggle-bars" aria-hidden="true" />
          <span className="visually-hidden">
            {menuOpen ? t('header.menuClose') : t('header.menuOpen')}
          </span>
        </button>

        <div id={menuId} className={`header-menu ${menuOpen ? 'is-open' : ''}`}>
          <nav className="main-nav" aria-label={t('header.mainNav')}>
            <NavItems items={items} locale={locale} />
          </nav>

          <div className={`header-search ${searchOpen ? 'is-open' : ''}`}>
            <button
              ref={searchToggle}
              type="button"
              className="search-button"
              aria-expanded={searchOpen}
              aria-controls={searchId}
              onClick={() => setSearchOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span className="visually-hidden">{searchOpen ? t('header.searchClose') : t('header.search')}</span>
            </button>
            <div id={searchId} className="header-search-panel">
              <SearchForm
                locale={locale}
                inputRef={searchInput}
                className="search-form header-search-form"
                onSearch={() => setSearchOpen(false)}
              />
            </div>
          </div>

          <Link to={localizedPath(locale, 'contact')} className="button-cta header-cta">
            <T k="header.contactCta" />
          </Link>
        </div>
      </div>
    </header>
  )
}
