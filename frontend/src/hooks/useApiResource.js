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
 * Le HTML pré-rendu montre l'état « loading » ; le contenu arrive au chargement.
 */
export function useApiResource(fetcher, deps, { isEmpty = () => false } = {}) {
  const [attempt, setAttempt] = useState(0)
  // Clé de la requête : un résultat ne vaut que pour la clé qui l'a produit.
  const key = JSON.stringify([...deps, attempt])
  const [result, setResult] = useState({ key: null, ...LOADING })

  useEffect(() => {
    const controller = new AbortController()
    fetcher(controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return
        setResult({ key, status: isEmpty(data) ? 'empty' : 'success', data, error: null })
      },
      (error) => {
        if (controller.signal.aborted) return
        setResult({ key, status: error instanceof ContentNotFoundError ? 'not-found' : 'error', data: null, error })
      },
    )
    return () => controller.abort()
    // fetcher et isEmpty sont recréés à chaque rendu : seule la clé compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const current = result.key === key ? result : LOADING
  return { status: current.status, data: current.data, error: current.error, retry }
}
