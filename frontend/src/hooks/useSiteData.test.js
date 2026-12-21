import { renderHook, waitFor } from '@testing-library/react'
import { fetchNavigation, fetchSiteSettings } from '../services/api/content.js'
import { useSiteData } from './useSiteData.js'

vi.mock('../services/api/content.js', () => ({
  fetchSiteSettings: vi.fn(),
  fetchNavigation: vi.fn(),
}))

describe('useSiteData', () => {
  beforeEach(() => vi.resetAllMocks())

  it('charge paramètres et menu depuis l’API dans la langue demandée', async () => {
    fetchSiteSettings.mockResolvedValue({ email: 'a@b.org' })
    fetchNavigation.mockResolvedValue([{ route: '/', label: 'Akèy' }])
    const { result } = renderHook(() => useSiteData('ht'))

    expect(result.current).toEqual({ settings: null, navigation: null })
    await waitFor(() => expect(result.current.navigation).not.toBeNull())
    expect(result.current.settings).toEqual({ email: 'a@b.org' })
    expect(fetchSiteSettings).toHaveBeenCalledWith('ht', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(fetchNavigation).toHaveBeenCalledWith('ht', expect.anything())
  })

  it('garde la version statique (null) si l’API ne répond pas', async () => {
    fetchSiteSettings.mockRejectedValue(new Error('réseau'))
    fetchNavigation.mockResolvedValue([{ route: '/', label: 'Accueil' }])
    const { result } = renderHook(() => useSiteData('fr'))

    await waitFor(() => expect(result.current.navigation).not.toBeNull())
    expect(result.current.settings).toBeNull()
  })
  it('garde le menu statique si l’API renvoie un menu vide', async () => {
    fetchSiteSettings.mockResolvedValue({ email: 'a@b.org' })
    fetchNavigation.mockResolvedValue([])
    const { result } = renderHook(() => useSiteData('fr'))

    await waitFor(() => expect(result.current.settings).not.toBeNull())
    expect(result.current.navigation).toBeNull()
  })
})
