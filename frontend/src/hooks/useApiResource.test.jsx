import { act, renderHook, waitFor } from '@testing-library/react'
import { ContentNotFoundError } from '../services/api/content.js'
import { useApiResource } from './useApiResource.js'

const deferred = () => {
  let resolve, reject
  const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)))
  return { promise, resolve, reject }
}

describe('useApiResource : données du build (M9)', () => {
  it('sans données initiales : chargement, puis succès', async () => {
    const { result } = renderHook(() => useApiResource(() => Promise.resolve({ a: 1 }), ['x']))
    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.data).toEqual({ a: 1 })
  })

  it('affiche tout de suite les données du build, puis les remplace par la réponse à jour', async () => {
    const d = deferred()
    const { result } = renderHook(() => useApiResource(() => d.promise, ['x'], { initial: { titre: 'build' } }))
    expect(result.current).toMatchObject({ status: 'success', data: { titre: 'build' } })
    await act(async () => d.resolve({ titre: 'à jour' }))
    expect(result.current.data).toEqual({ titre: 'à jour' })
  })

  it('panne réseau : les données du build restent affichées', async () => {
    const d = deferred()
    const { result } = renderHook(() => useApiResource(() => d.promise, ['x'], { initial: { titre: 'build' } }))
    await act(async () => d.reject(new Error('réseau')))
    expect(result.current).toMatchObject({ status: 'success', data: { titre: 'build' } })
  })

  it('contenu retiré depuis le build (404) : « introuvable »', async () => {
    const d = deferred()
    const { result } = renderHook(() => useApiResource(() => d.promise, ['x'], { initial: { titre: 'build' } }))
    await act(async () => d.reject(new ContentNotFoundError('/x')))
    expect(result.current).toMatchObject({ status: 'not-found', data: null })
  })

  it('données du build vides : état « vide » selon isEmpty', () => {
    const { result } = renderHook(() =>
      useApiResource(() => new Promise(() => {}), ['x'], { initial: [], isEmpty: (items) => items.length === 0 }),
    )
    expect(result.current.status).toBe('empty')
  })
})
