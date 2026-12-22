import DOMPurify from 'dompurify'
import { JSDOM } from 'jsdom'
import { renderToReadableStream } from 'react-dom/server'
import { ServerRouter } from 'react-router'
import { setServerPurifier } from './components/rich-text-sanitize.js'

/**
 * Point d'entrée serveur, utilisé seulement au build pour le pré-rendu
 * (ssr: false) : jamais envoyé au navigateur ni exécuté en production.
 *
 * Repris du point d'entrée « web » par défaut de React Router, avec deux
 * différences (M9) :
 * - DOMPurify reçoit un DOM (jsdom, recommandé par DOMPurify côté serveur) :
 *   le texte riche est assaini avec la même configuration que dans le
 *   navigateur (CLAUDE.md règle 5) et figure dans le HTML pré-rendu ; le
 *   rendu est identique à l'hydratation ;
 * - le rendu attend toujours la fin du contenu (génération statique).
 */
setServerPurifier(DOMPurify(new JSDOM('').window))

export const streamTimeout = 5_000

export default async function handleRequest(request, responseStatusCode, responseHeaders, routerContext) {
  if (request.method.toUpperCase() === 'HEAD') {
    return new Response(null, { status: responseStatusCode, headers: responseHeaders })
  }

  let shellRendered = false
  const body = await renderToReadableStream(<ServerRouter context={routerContext} url={request.url} />, {
    signal: AbortSignal.timeout(streamTimeout + 1000),
    onError(error) {
      responseStatusCode = 500
      if (shellRendered) console.error(error)
    },
  })
  shellRendered = true
  await body.allReady

  responseHeaders.set('Content-Type', 'text/html')
  return new Response(body, { headers: responseHeaders, status: responseStatusCode })
}
