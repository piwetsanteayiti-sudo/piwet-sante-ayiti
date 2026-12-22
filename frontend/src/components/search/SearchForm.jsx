import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { isSearchable, normalizeQuery, searchHref } from './search-logic.js'

/**
 * Formulaire de recherche globale (en-tête et page de résultats). Formulaire
 * GET vers /:lang/rechercher : il fonctionne aussi sans JavaScript. Avec
 * JavaScript, la navigation reste dans l'application ; une saisie de moins
 * de 2 caractères affiche une consigne au lieu d'appeler l'API.
 */
export function SearchForm({ locale, defaultValue = '', className = 'search-form', inputRef, autoFocus = false, onSearch }) {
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
        placeholder={t('search.placeholder')}
        autoComplete="off"
        autoFocus={autoFocus}
        aria-invalid={tooShort || undefined}
        aria-describedby={tooShort ? hintId : undefined}
        onChange={() => tooShort && setTooShort(false)}
      />
      <button type="submit" className="search-form__submit">
        <T k="search.submit" />
      </button>
      {tooShort && (
        <p id={hintId} className="search-form__hint" role="alert">
          <T k="search.tooShort" />
        </p>
      )}
    </form>
  )
}
