import { CatalogListPage } from '../components/catalog/CatalogPages.jsx'
import { fetchServiceList } from '../services/api/content.js'
import { buildData, clientBuildData, routeLocale } from '../services/api/prerender.js'

/** Données de la liste au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const locale = routeLocale(params)
  return locale ? buildData(() => fetchServiceList(locale)) : { data: null }
}

export const clientLoader = clientBuildData

/** Services institutionnels (cahier § 7.2, § 7.3). */
export default function ServicesPage({ loaderData }) {
  return <CatalogListPage kind="services" initial={loaderData?.data} />
}
