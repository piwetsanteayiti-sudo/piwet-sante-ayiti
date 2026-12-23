import {
  LOCALES,
  NEWSLETTER_PAGE_PATHS,
  PAGES,
  PAGE_REDIRECTS,
  SEARCH_PAGE_PATH,
  SITEMAP_PAGE_PATH,
  localizedPath,
} from './src/config/site.js'
import { contentPaths } from './scripts/prerender-paths.mjs'

/**
 * Pré-rendu statique (décision A1) : chaque page publique est générée en HTML
 * pour chaque langue au moment du build (build/client).
 * - `/` est pré-rendu : page de redirection vers la langue préférée.
 * - M9 : les fiches publiées (domaines, services, publications, actualités)
 *   sont aussi pré-rendues, leur liste étant lue dans l'API publique
 *   (VITE_API_URL) au moment du build ; leurs données sont chargées au build
 *   par le `loader` de chaque route. Sans API (CI), seules les pages fixes
 *   sont pré-rendues, comme avant.
 * - Les chemins non pré-rendus (/admin/*, fiches publiées après le build)
 *   sont servis par build/client/__spa-fallback.html, que l'hébergement doit
 *   utiliser comme repli.
 */
const staticPaths = [
  '/',
  ...LOCALES.flatMap((locale) => PAGES.map((page) => localizedPath(locale, page.path))),
  // Page de résultats de la recherche (M6) : coquille pré-rendue, résultats
  // chargés dans le navigateur à partir de ?q=.
  ...LOCALES.map((locale) => localizedPath(locale, SEARCH_PAGE_PATH)),
  // Plan du site (étape 3 de la refonte UX/UI) : indexable, dans sitemap.xml.
  ...LOCALES.map((locale) => localizedPath(locale, SITEMAP_PAGE_PATH)),
  // Pages des liens de l'infolettre (M8) : coquilles pré-rendues, noindex.
  ...LOCALES.flatMap((locale) => NEWSLETTER_PAGE_PATHS.map((path) => localizedPath(locale, path))),
  // Anciennes pages : HTML de redirection permanente (meta refresh), hors sitemap.
  ...LOCALES.flatMap((locale) => Object.keys(PAGE_REDIRECTS).map((path) => localizedPath(locale, path))),
]

export default {
  appDirectory: 'src',
  ssr: false,
  async prerender() {
    return [...staticPaths, ...(await contentPaths(process.env.VITE_API_URL))]
  },
}
