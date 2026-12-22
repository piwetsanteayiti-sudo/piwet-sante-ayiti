/**
 * Menu de l'administration par rôle (matrice-permissions.md). Confort
 * seulement : l'API refuse (403) toute action d'un rôle non autorisé, quoi
 * qu'affiche le menu.
 *
 * `ready: false` : écran livré par une PR suivante de M7 (C2 : médias ;
 * D : messages, utilisateurs, journal, paramètres, traductions) ; l'entrée
 * est masquée jusque-là. `match` : préfixe d'URL qui active l'entrée (groupe
 * de contenus à onglets).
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
