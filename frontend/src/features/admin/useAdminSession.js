/**
 * Session d'administration — squelette M0.
 * M7 branchera ici Supabase Auth (connexion, MFA, rafraîchissement, avec la
 * clé publique uniquement) puis GET /api/v1/admin/me pour le rôle.
 * Tant que M7 n'est pas livré, personne n'est authentifié : la garde de
 * /admin affiche toujours « Connexion requise ».
 */
export function useAdminSession() {
  return { status: 'anonymous', role: null }
}
