import { LOCALES } from '../../config/site.js'

/**
 * Données chargées au build pour le HTML pré-rendu (M9, cahier § 18.4).
 *
 * Le `loader` d'une route s'exécute pendant le pré-rendu, avec l'API publique
 * (VITE_API_URL au moment du build). Toute erreur (API absente comme en CI,
 * contenu non publié, réponse invalide) donne { data: null } : la page est
 * alors pré-rendue comme avant, et le navigateur charge les données.
 * Seules des routes publiques sont appelées : aucun jeton, aucune donnée
 * non publiée (l'API filtre status = 'published').
 */
export async function buildData(load) {
  try {
    return { data: await load() }
  } catch {
    return { data: null }
  }
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Langue de la route si elle est valide, sinon null (aucun appel). */
export const routeLocale = (params) => (LOCALES.includes(params?.lang) ? params.lang : null)

/**
 * Langue et slug d'une fiche s'ils sont valides, sinon null : la fiche de
 * réserve du build (« -reserve ») et tout slug invalide ne déclenchent aucun
 * appel à l'API.
 */
export function routeEntry(params) {
  const locale = routeLocale(params)
  return locale && SLUG.test(params?.slug ?? '') ? { locale, slug: params.slug } : null
}

/**
 * `clientLoader` des routes pré-rendues : en navigation dans le navigateur,
 * reprend les données du build (fichier .data) si la page a été pré-rendue ;
 * sinon (contenu publié après le build) renvoie { data: null } et la page
 * charge ses données par l'API, comme avant.
 */
export async function clientBuildData({ serverLoader }) {
  try {
    return await serverLoader()
  } catch {
    return { data: null }
  }
}
