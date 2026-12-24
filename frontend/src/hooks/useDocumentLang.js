import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { DEFAULT_LOCALE, isLocale } from '../config/site.js'

/**
 * Langue du document, déduite du premier segment de l'URL.
 *
 * L'attribut `lang` de <html> est rendu par `Layout` (root.jsx). Les pages
 * servies par la coquille (__spa-fallback.html : page introuvable, fiches
 * publiées après le build) sont pré-rendues avec lang="ht", et React ne
 * corrige pas un attribut différent à l'hydratation (ANO-06) : l'effet écrit
 * donc la bonne langue dans le document après chaque changement.
 */
export function useDocumentLang() {
  const segment = useLocation().pathname.split('/')[1]
  const lang = isLocale(segment) ? segment : DEFAULT_LOCALE

  useEffect(() => {
    if (document.documentElement.lang !== lang) document.documentElement.lang = lang
  }, [lang])

  return lang
}
