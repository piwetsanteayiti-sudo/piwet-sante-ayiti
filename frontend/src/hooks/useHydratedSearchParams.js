import { useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router'

const EMPTY = new URLSearchParams()
const noSubscription = () => () => {}
const inBrowser = () => true
const inPrerender = () => false

/**
 * Paramètres d'URL sûrs pour l'hydratation (ANO-03). Le HTML est pré-rendu
 * au build sans chaîne de requête : pendant l'hydratation, la page doit
 * produire le même rendu, donc sans paramètres ; juste après, les vrais
 * paramètres (?category=, ?q=, ?page=…) sont appliqués. Lors d'une
 * navigation dans l'application, ils sont lus dès le premier rendu.
 */
export function useHydratedSearchParams() {
  const [searchParams] = useSearchParams()
  const hydrated = useSyncExternalStore(noSubscription, inBrowser, inPrerender)
  return hydrated ? searchParams : EMPTY
}
