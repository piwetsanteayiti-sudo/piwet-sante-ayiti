import { useEffect, useState } from 'react'
import { AdminForbiddenError } from '../../../services/api/admin.js'

/**
 * Chargement d'une ressource d'administration. `key` change quand les
 * paramètres changent (null : rien à charger). L'état « chargement » est
 * déduit au rendu tant que la réponse ne correspond pas à la clé.
 * status : loading | ready | not-found | forbidden | error.
 */
export function useAdminRequest(key, load) {
  const [attempt, setAttempt] = useState(0)
  const fullKey = key === null ? null : `${key}#${attempt}`
  const [result, setResult] = useState({ key: null, status: 'loading' })

  useEffect(() => {
    if (fullKey === null) return undefined
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setResult({ key: fullKey, status: 'ready', data }),
      (error) => {
        if (controller.signal.aborted) return
        const status = error?.response?.status
        const forbidden = error instanceof AdminForbiddenError || status === 403
        setResult({ key: fullKey, status: status === 404 ? 'not-found' : forbidden ? 'forbidden' : 'error' })
      },
    )
    return () => controller.abort()
    // `load` dépend des mêmes paramètres que `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey])

  const current = result.key === fullKey && fullKey !== null ? result : { status: 'loading' }
  return {
    ...current,
    retry: () => setAttempt((n) => n + 1),
    replace: (data) => setResult({ key: fullKey, status: 'ready', data }),
  }
}
