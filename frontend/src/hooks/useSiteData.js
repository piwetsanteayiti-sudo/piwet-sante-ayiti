import { useEffect, useState } from 'react'
import { fetchNavigation, fetchSiteSettings } from '../services/api/content.js'

/**
 * Paramètres du site et menu, chargés depuis l'API dans le navigateur.
 * Tant que l'API n'a pas répondu (et dans le HTML pré-rendu), `navigation`
 * et `settings` valent null : les composants affichent alors leur version
 * statique (menu issu de src/config/site.js et des traductions), pour que le
 * HTML pré-rendu contienne toujours des liens exploitables par les moteurs.
 */
export function useSiteData(locale) {
  const [state, setState] = useState({ settings: null, navigation: null })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.allSettled([
      fetchSiteSettings(locale, { signal }),
      fetchNavigation(locale, { signal }),
    ]).then(([settings, navigation]) => {
      if (signal.aborted) return
      if (import.meta.env.DEV) {
        for (const result of [settings, navigation]) {
          if (result.status === 'rejected' && result.reason?.name !== 'CanceledError') {
            console.warn(`[api] ${result.reason?.message} — version statique affichée.`)
          }
        }
      }
      setState({
        settings: settings.status === 'fulfilled' ? settings.value : null,
        // Un menu vide garde le menu statique : le site reste navigable.
        navigation:
          navigation.status === 'fulfilled' && navigation.value.length > 0
            ? navigation.value
            : null,
      })
    })
    return () => controller.abort()
  }, [locale])

  return state
}
