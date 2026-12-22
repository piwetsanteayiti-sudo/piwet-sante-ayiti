import { useCallback, useEffect, useState } from 'react'
import { ContentNotFoundError } from '../services/api/content.js'

const LOADING = { status: 'loading', data: null, error: null }

/**
 * Charge une ressource de l'API dans le navigateur et expose son état
 * (définition de terminé : chargement, vide, erreur, succès, introuvable).
 *
 * fetcher(signal) → Promise ; deps : relance quand elles changent (ex. langue).
 * isEmpty(data) : true si la réponse ne contient rien à afficher.
 * error : l'erreur d'origine en cas d'échec (ex. limite de débit, 429).
 *
 * initial (M9) : données chargées au build pour le HTML pré-rendu (loader de
 * la route). Elles sont affichées tout de suite, y compris pendant
 * l'hydratation (même rendu que le HTML), puis rafraîchies par l'API : une
 * réponse à jour les remplace, un 404 (contenu retiré depuis le build)
 * affiche « introuvable », une panne réseau les laisse affichées.
 * Sans données initiales, le HTML pré-rendu montre l'état « loading ».
 */
export function useApiResource(fetcher, deps, { isEmpty = () => false, initial = null } = {}) {
  const [attempt, setAttempt] = useState(0)
  // Clé de la requête : un résultat ne vaut que pour la clé qui l'a produit.
  const key = JSON.stringify([...deps, attempt])
  const fromBuild = initial != null ? { status: isEmpty(initial) ? 'empty' : 'success', data: initial, error: null } : null
  const [result, setResult] = useState(() => (fromBuild ? { key, ...fromBuild } : { key: null, ...LOADING }))

  useEffect(() => {
    const controller = new AbortController()
    fetcher(controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return
        setResult({ key, status: isEmpty(data) ? 'empty' : 'success', data, error: null })
      },
      (error) => {
        if (controller.signal.aborted) return
        const notFound = error instanceof ContentNotFoundError
        // Panne passagère : les données du build restent affichées.
        if (fromBuild && !notFound) return
        setResult({ key, status: notFound ? 'not-found' : 'error', data: null, error })
      },
    )
    return () => controller.abort()
    // fetcher, isEmpty et initial sont recréés à chaque rendu : seule la clé compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const current = result.key === key ? result : (fromBuild ?? LOADING)
  return { status: current.status, data: current.data, error: current.error, retry }
}
