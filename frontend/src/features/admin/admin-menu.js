/**
 * Menu de l'administration par rôle (matrice-permissions.md). Confort
 * seulement : l'API refuse (403) toute action d'un rôle non autorisé, quoi
 * qu'affiche le menu.
 *
 * `ready: false` : écran livré par une PR suivante de M7 (C : contenus et
 * médias, D : messages, utilisateurs, journal, paramètres, traductions) ;
 * l'entrée est masquée jusque-là.
 */
const ALL = ['admin', 'editor', 'translator']

export const ADMIN_MENU = [
  { key: 'dashboard', path: '/admin', roles: ALL, ready: true, end: true },
  { key: 'pages', path: '/admin/pages', roles: ALL, ready: false },
  { key: 'institution', path: '/admin/a-propos', roles: ALL, ready: false },
  { key: 'navigation', path: '/admin/navigation', roles: ALL, ready: false },
  { key: 'expertise', path: '/admin/expertise', roles: ALL, ready: false },
  { key: 'publications', path: '/admin/publications', roles: ALL, ready: false },
  { key: 'news', path: '/admin/actualites', roles: ALL, ready: false },
  { key: 'partnerships', path: '/admin/partenariats', roles: ALL, ready: false },
  { key: 'media', path: '/admin/medias', roles: ALL, ready: false },
  { key: 'translations', path: '/admin/traductions', roles: ALL, ready: false },
  { key: 'messages', path: '/admin/messages', roles: ['admin'], ready: false },
  { key: 'users', path: '/admin/utilisateurs', roles: ['admin'], ready: false },
  { key: 'audit', path: '/admin/journal', roles: ['admin'], ready: false },
  { key: 'settings', path: '/admin/parametres', roles: ['admin'], ready: false },
  { key: 'account', path: '/admin/compte', roles: ALL, ready: true },
]

/** Entrées visibles pour un rôle (rôle inconnu → aucune). */
export function menuForRole(role, { includePending = false } = {}) {
  return ADMIN_MENU.filter((item) => item.roles.includes(role) && (includePending || item.ready))
}
