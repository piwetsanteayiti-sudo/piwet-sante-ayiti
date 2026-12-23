import { redirect } from 'react-router'
import { PAGE_REDIRECTS, localizedPath } from '../config/site.js'
import { routeLocale } from '../services/api/prerender.js'

/**
 * Ancienne page « Recherche » (§ 13.4), fusionnée dans « Recherche et
 * publications » (/publications, décision du 23/12/2026) : elle ne
 * présentait que les publications récentes et un lien vers le catalogue.
 * Redirection permanente : au build, le pré-rendu écrit une page de
 * redirection (meta refresh) ; dans le navigateur, la navigation est
 * redirigée avant tout rendu. Les liens existants restent valides.
 */
function researchRedirect({ params }) {
  const locale = routeLocale(params) ?? 'fr'
  return redirect(localizedPath(locale, PAGE_REDIRECTS.recherche), 301)
}

export const loader = researchRedirect
export const clientLoader = researchRedirect

export default function ResearchPage() {
  return null
}
