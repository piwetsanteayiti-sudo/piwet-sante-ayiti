import { useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { LOCALES } from '../config/site.js'
import { switchLocalePath } from './navigation.js'

/** Vrai après l'hydratation (faux pendant le pré-rendu et l'hydratation). */
const noSubscription = () => () => {}
const inBrowser = () => true
const inPrerender = () => false

/** Noms des langues dans leur propre langue (endonymes, non traduits). */
const LANGUAGE_NAMES = { ht: 'Kreyòl', fr: 'Français', es: 'Español', en: 'English' }

/**
 * Sélecteur de langue. `labelKey` : nom de la zone de navigation ; il doit
 * être différent pour chaque sélecteur affiché sur la page (en-tête, pied de
 * page), pour que les lecteurs d'écran distinguent les deux zones.
 */
export function LanguageSwitcher({ locale, className = '', labelKey = 'header.languageSwitcher' }) {
  const { t } = useTranslation()
  // L'ancre (#…) n'est pas recopiée : elle peut porter un jeton (liens de
  // l'infolettre, M8) et elle est absente du HTML pré-rendu (pas d'écart
  // d'hydratation).
  const { pathname, search } = useLocation()
  // Le HTML pré-rendu n'a pas de paramètres d'URL, et React ne corrige pas
  // un `href` différent à l'hydratation (ANO-07) : les paramètres (filtres,
  // recherche) sont ajoutés au rendu qui suit l'hydratation.
  const hydrated = useSyncExternalStore(noSubscription, inBrowser, inPrerender)
  const query = hydrated ? search : ''

  return (
    <nav className={`language-switcher ${className}`} aria-label={t(labelKey)}>
      <ul>
        {LOCALES.map((code) => (
          <li key={code}>
            <Link
              to={switchLocalePath(pathname, query, '', code)}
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
