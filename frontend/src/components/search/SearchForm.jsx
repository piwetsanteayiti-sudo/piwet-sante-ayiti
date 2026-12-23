import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { isSearchable, normalizeQuery, searchHref } from './search-logic.js'

/** Loupe décorative (le libellé du bouton est porté par un texte masqué). */
export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Formulaire de recherche globale (en-tête et page de résultats). Formulaire
 * GET vers /:lang/rechercher : il fonctionne aussi sans JavaScript. Avec
 * JavaScript, la navigation reste dans l'application ; une saisie de moins
 * de 2 caractères affiche une consigne au lieu d'appeler l'API.
 * `placeholder` remplace le texte indicatif ; `iconSubmit` affiche une loupe
 * (libellé gardé pour les lecteurs d'écran) au lieu du mot « Rechercher ».
 */
export function SearchForm({
  locale,
  defaultValue = '',
  className = 'search-form',
  inputRef,
  autoFocus = false,
  onSearch,
  placeholder,
  iconSubmit = false,
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const inputId = useId()
  const hintId = useId()
  const [tooShort, setTooShort] = useState(false)

  const onSubmit = (event) => {
    event.preventDefault()
    const q = normalizeQuery(new FormData(event.currentTarget).get('q'))
    if (!isSearchable(q)) {
      setTooShort(true)
      return
    }
    setTooShort(false)
    onSearch?.()
    navigate(searchHref(locale, q))
  }

  return (
    <form role="search" method="get" action={searchHref(locale, '')} className={className} onSubmit={onSubmit} noValidate>
      <label htmlFor={inputId} className="visually-hidden">
        <T k="search.label" />
      </label>
      <input
        id={inputId}
        ref={inputRef}
        type="search"
        name="q"
        defaultValue={defaultValue}
        maxLength={100}
        placeholder={placeholder ?? t('search.placeholder')}
        autoComplete="off"
        autoFocus={autoFocus}
        aria-invalid={tooShort || undefined}
        aria-describedby={tooShort ? hintId : undefined}
        onChange={() => tooShort && setTooShort(false)}
      />
      <button type="submit" className={`search-form__submit${iconSubmit ? ' search-form__submit--icon' : ''}`}>
        {iconSubmit ? (
          <>
            <SearchIcon />
            <span className="visually-hidden">
              <T k="search.submit" />
            </span>
          </>
        ) : (
          <T k="search.submit" />
        )}
      </button>
      {tooShort && (
        <p id={hintId} className="search-form__hint" role="alert">
          <T k="search.tooShort" />
        </p>
      )}
    </form>
  )
}
