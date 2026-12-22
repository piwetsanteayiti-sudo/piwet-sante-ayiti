import { CatalogListPage } from '../components/catalog/CatalogPages.jsx'
import { fetchExpertiseList } from '../services/api/content.js'
import { buildData, clientBuildData, routeLocale } from '../services/api/prerender.js'

/** Données de la liste au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const locale = routeLocale(params)
  return locale ? buildData(() => fetchExpertiseList(locale)) : { data: null }
}

export const clientLoader = clientBuildData

/** Domaines d'expertise (cahier § 7.1, § 7.3). */
export default function ExpertisePage({ loaderData }) {
  return <CatalogListPage kind="expertise" initial={loaderData?.data} />
}
