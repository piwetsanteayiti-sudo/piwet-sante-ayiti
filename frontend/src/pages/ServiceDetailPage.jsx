import { CatalogDetailPage } from '../components/catalog/CatalogPages.jsx'
import { fetchService } from '../services/api/content.js'
import { buildData, clientBuildData, routeEntry } from '../services/api/prerender.js'

/** Données de la fiche au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const entry = routeEntry(params)
  return entry ? buildData(() => fetchService(entry.slug, entry.locale)) : { data: null }
}

export const clientLoader = clientBuildData

/** Fiche d'un service (cahier § 7, § 10.3). */
export default function ServiceDetailPage({ loaderData }) {
  return <CatalogDetailPage kind="services" initial={loaderData?.data} />
}
