import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router'
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, isLocale, localizedPath } from '../config/site.js'

function preferredLocale() {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (isLocale(stored)) return stored
  } catch {
    // Stockage indisponible : langue par défaut.
  }
  return DEFAULT_LOCALE
}

/**
 * « / » : redirige vers la langue choisie précédemment, sinon vers HT
 * (langue par défaut, à confirmer § 22). Cible x-default des hreflang.
 * Sans JavaScript, la balise refresh redirige vers la langue par défaut après
 * un court délai (laissé au script pour appliquer la préférence enregistrée).
 */
export default function RootRedirect() {
  const navigate = useNavigate()

  useEffect(() => {
    navigate(localizedPath(preferredLocale()), { replace: true })
  }, [navigate])

  return (
    <main className="container page">
      <title>PIWÈT SANTE AYITI</title>
      <meta httpEquiv="refresh" content={`2; url=${localizedPath(DEFAULT_LOCALE)}`} />
      <p>
        <Link to={localizedPath(DEFAULT_LOCALE)}>PIWÈT SANTE AYITI</Link>
      </p>
    </main>
  )
}
