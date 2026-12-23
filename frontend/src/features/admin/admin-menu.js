/**
 * Menu de l'administration par rôle (matrice-permissions.md). Confort
 * seulement : l'API refuse (403) toute action d'un rôle non autorisé, quoi
 * qu'affiche le menu.
 *
 * `ready: false` : écran pas encore livré, entrée masquée (depuis la PR D
 * de M7, toutes les entrées sont livrées). `match` : préfixe d'URL qui
 * active l'entrée (groupe de contenus à onglets).
 */
const ALL = ['admin', 'editor', 'translator']

export const ADMIN_MENU = [
  { key: 'dashboard', path: '/admin', roles: ALL, ready: true, end: true },
  { key: 'pages', path: '/admin/pages', roles: ALL, ready: true },
  { key: 'institution', path: '/admin/a-propos/valeurs', match: '/admin/a-propos', roles: ALL, ready: true },
  { key: 'navigation', path: '/admin/navigation', roles: ALL, ready: true },
  { key: 'expertise', path: '/admin/expertise/domaines', match: '/admin/expertise', roles: ALL, ready: true },
  { key: 'publications', path: '/admin/publications', roles: ALL, ready: true },
  { key: 'news', path: '/admin/actualites', roles: ALL, ready: true },
  { key: 'partnerships', path: '/admin/partenariats/types', match: '/admin/partenariats', roles: ALL, ready: true },
  { key: 'media', path: '/admin/medias', roles: ALL, ready: true },
  { key: 'translations', path: '/admin/traductions', roles: ALL, ready: true },
  { key: 'messages', path: '/admin/messages', roles: ['admin'], ready: true },
  { key: 'newsletter', path: '/admin/infolettre', roles: ['admin'], ready: true },
  { key: 'users', path: '/admin/utilisateurs', roles: ['admin'], ready: true },
  { key: 'audit', path: '/admin/journal', roles: ['admin'], ready: true },
  { key: 'settings', path: '/admin/parametres', roles: ['admin'], ready: true },
  { key: 'account', path: '/admin/compte', roles: ALL, ready: true },
]

/** Entrées visibles pour un rôle (rôle inconnu → aucune). */
export function menuForRole(role, { includePending = false } = {}) {
  return ADMIN_MENU.filter((item) => item.roles.includes(role) && (includePending || item.ready))
}
