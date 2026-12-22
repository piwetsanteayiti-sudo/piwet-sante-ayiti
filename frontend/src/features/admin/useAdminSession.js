import { createContext, useContext } from 'react'

/**
 * Session d'administration (M7), fournie par AdminSessionProvider :
 * { status, profile?, notice?, linkType?, signIn, signOut, verifyMfa, … }.
 *
 * status : loading | unconfigured | error | anonymous | password-setup |
 * mfa-challenge | mfa-enroll | authenticated.
 * Hors fournisseur, personne n'est authentifié.
 */
export const AdminSessionContext = createContext(null)

const ANONYMOUS = { status: 'anonymous', profile: null }

export function useAdminSession() {
  return useContext(AdminSessionContext) ?? ANONYMOUS
}
