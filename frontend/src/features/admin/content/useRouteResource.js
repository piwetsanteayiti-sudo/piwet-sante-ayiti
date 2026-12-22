import { useMatches } from 'react-router'
import { resourceByKey } from './resources.js'

/** Ressource de la route courante, d'après son id (« admin-list-<clé> », « admin-edit-<clé> »). */
export function useRouteResource(prefix) {
  const matches = useMatches()
  const id = matches[matches.length - 1]?.id ?? ''
  return id.startsWith(prefix) ? resourceByKey(id.slice(prefix.length)) : null
}
