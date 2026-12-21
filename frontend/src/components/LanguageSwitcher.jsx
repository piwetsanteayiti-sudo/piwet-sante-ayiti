import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { LOCALES } from '../config/site.js'
import { switchLocalePath } from './navigation.js'

/** Noms des langues dans leur propre langue (endonymes, non traduits). */
const LANGUAGE_NAMES = { ht: 'Kreyòl', fr: 'Français', es: 'Español', en: 'English' }

export function LanguageSwitcher({ locale, className = '' }) {
  const { t } = useTranslation()
  const { pathname, search, hash } = useLocation()

  return (
    <nav className={`language-switcher ${className}`} aria-label={t('header.languageSwitcher')}>
      <ul>
        {LOCALES.map((code) => (
          <li key={code}>
            <Link
              to={switchLocalePath(pathname, search, hash, code)}
              hrefLang={code}
              lang={code}
              aria-current={code === locale ? 'true' : undefined}
              title={LANGUAGE_NAMES[code]}
            >
              <span aria-hidden="true">{code.toUpperCase()}</span>
              <span className="visually-hidden">{LANGUAGE_NAMES[code]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
