import { apiClient } from './client.js'
import {
  AdminForbiddenError,
  AdminUnauthorizedError,
  adminClient,
  fetchAdminMe,
  setAdminTokenProvider,
  setUnauthorizedHandler,
} from './admin.js'

function respond(status, data) {
  return async (config) => {
    respond.lastConfig = config
    if (status >= 400) {
      const error = new Error(`HTTP ${status}`)
      error.response = { status, data, headers: {}, config }
      error.config = config
      throw error
    }
    return { status, data, headers: {}, config, statusText: 'OK' }
  }
}

afterEach(() => {
  setAdminTokenProvider(null)
  setUnauthorizedHandler(null)
  delete adminClient.defaults.adapter
})

describe('client de l’API d’administration', () => {
  it('ajoute le jeton de la session dans Authorization', async () => {
    setAdminTokenProvider(async () => 'jeton-test')
    adminClient.defaults.adapter = respond(200, { id: 'p1', role: 'editor', displayName: 'Éd', aal: 'aal1', mfaRequired: false })
    const me = await fetchAdminMe()
    expect(respond.lastConfig.headers.get('Authorization')).toBe('Bearer jeton-test')
    expect(respond.lastConfig.withCredentials).toBe(false)
    expect(me).toEqual({ id: 'p1', role: 'editor', displayName: 'Éd', aal: 'aal1', mfaRequired: false })
  })

  it('sans jeton, n’envoie pas d’en-tête Authorization', async () => {
    adminClient.defaults.adapter = respond(200, { id: 'p1', role: 'admin', displayName: null, aal: 'aal2', mfaRequired: true })
    await fetchAdminMe()
    expect(respond.lastConfig.headers.get('Authorization')).toBeFalsy()
  })

  it('le client public ne porte jamais de jeton', () => {
    expect(apiClient).not.toBe(adminClient)
    expect(apiClient.interceptors.request.handlers.filter(Boolean)).toHaveLength(0)
    expect(apiClient.defaults.headers.common?.Authorization).toBeUndefined()
  })

  it('401 : prévient la session et rejette AdminUnauthorizedError', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    adminClient.defaults.adapter = respond(401, { message: 'Authentification requise' })
    await expect(fetchAdminMe()).rejects.toBeInstanceOf(AdminUnauthorizedError)
    expect(handler).toHaveBeenCalledOnce()
  })

  it('403 : distingue le refus MFA du refus de rôle', async () => {
    adminClient.defaults.adapter = respond(403, { message: 'Double authentification requise' })
    await expect(adminClient.get('/admin/dashboard')).rejects.toMatchObject({ mfa: true })
    adminClient.defaults.adapter = respond(403, { message: 'Accès refusé' })
    const error = await adminClient.get('/admin/users').catch((e) => e)
    expect(error).toBeInstanceOf(AdminForbiddenError)
    expect(error.mfa).toBe(false)
  })

  it('rejette un profil au rôle ou au niveau inconnu', async () => {
    adminClient.defaults.adapter = respond(200, { id: 'p1', role: 'superadmin', aal: 'aal2' })
    await expect(fetchAdminMe()).rejects.toThrow('Réponse inattendue')
    adminClient.defaults.adapter = respond(200, { id: 'p1', role: 'admin', aal: 'aal3' })
    await expect(fetchAdminMe()).rejects.toThrow('Réponse inattendue')
  })
})
