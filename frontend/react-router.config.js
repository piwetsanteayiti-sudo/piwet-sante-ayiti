import { LOCALES, PAGES, localizedPath } from './src/config/site.js'

/**
 * Pré-rendu statique (décision A1) : chaque page publique est générée en HTML
 * pour chaque langue au moment du build (build/client).
 * - `/` est pré-rendu : page de redirection vers la langue préférée.
 * - Les chemins non pré-rendus (/admin/*, futurs détails par slug) sont servis
 *   par build/client/__spa-fallback.html, que l'hébergement doit utiliser
 *   comme repli.
 * - Les pages de détail (/publications/:slug…) seront ajoutées ici à partir
 *   de l'API dans leurs modules (M2, M3, M4).
 */
export default {
  appDirectory: 'src',
  ssr: false,
  prerender: [
    '/',
    ...LOCALES.flatMap((locale) => PAGES.map((page) => localizedPath(locale, page.path))),
  ],
}
