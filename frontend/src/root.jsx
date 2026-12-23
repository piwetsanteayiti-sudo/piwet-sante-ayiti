import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation } from 'react-router'
import './i18n/index.js'
/* Polices du Guide UI, hébergées avec le site (aucun CDN) ; sous-ensemble latin
   (créole, français, espagnol, anglais) et seules graisses utilisées.
   Inter 600 n'est pas chargée (allègement, refonte UX/UI étape 6) : le
   navigateur affiche le semi-gras d'Inter avec la graisse 700. */
import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-700.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-700.css'
import './styles/tokens.css'
import './styles/base.css'
import { DEFAULT_LOCALE, isLocale } from './config/site.js'

/** Langue du document, déduite du premier segment de l'URL. */
function useDocumentLang() {
  const segment = useLocation().pathname.split('/')[1]
  return isLocale(segment) ? segment : DEFAULT_LOCALE
}

export function Layout({ children }) {
  const lang = useDocumentLang()
  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#087A3E" />
        {/* Icônes (frontend/public, générées par scripts/favicon.py depuis le symbole officiel). */}
        <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  return <Outlet />
}

/** Erreur inattendue : message générique, sans détail technique. */
export function ErrorBoundary() {
  return (
    <main className="container error-page">
      <h1>Une erreur est survenue</h1>
      <p>Merci de réessayer plus tard.</p>
      <p>
        <a href="/">PIWÈT SANTE AYITI</a>
      </p>
    </main>
  )
}
