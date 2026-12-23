import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { LOCALES } from '../config/site.js'
import { switchLocalePath } from './navigation.js'

/** Noms des langues dans leur propre langue (endonymes, non traduits). */
const LANGUAGE_NAMES = { ht: 'Kreyòl', fr: 'Français', es: 'Español', en: 'English' }

export function LanguageSwitcher({ locale, className = '' }) {
  const { t } = useTranslation()
  // L'ancre (#…) n'est pas recopiée : elle peut porter un jeton (liens de
  // l'infolettre, M8) et elle est absente du HTML pré-rendu (pas d'écart
  // d'hydratation).
  const { pathname, search } = useLocation()

  return (
    <nav className={`language-switcher ${className}`} aria-label={t('header.languageSwitcher')}>
      <ul>
        {LOCALES.map((code) => (
          <li key={code}>
            <Link
              to={switchLocalePath(pathname, search, '', code)}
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
