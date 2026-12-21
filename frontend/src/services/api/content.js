import { apiClient } from './client.js'

/** GET /site-settings?locale= : coordonnées et réseaux sociaux visibles. */
export async function fetchSiteSettings(locale, { signal } = {}) {
  const { data } = await apiClient.get('/site-settings', { params: { locale }, signal })
  return data
}

/** GET /navigation?locale= : menu publié, libellés localisés (avec repli signalé). */
export async function fetchNavigation(locale, { signal } = {}) {
  const { data } = await apiClient.get('/navigation', { params: { locale }, signal })
  return data
}
