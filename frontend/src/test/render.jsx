import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router'
import i18n from '../i18n/index.js'

/**
 * Rend un élément dans un routeur en mémoire, à l'URL donnée, avec l'i18n
 * de la langue du préfixe. routes : routes supplémentaires (ex. layout).
 */
export function renderAt(url, element, { routes } = {}) {
  const locale = url.split('/')[1] || 'ht'
  const router = createMemoryRouter(
    routes ?? [{ path: '/:lang/*', element }, { path: '*', element }],
    { initialEntries: [url] },
  )
  const instance = i18n.cloneInstance({ lng: ['ht', 'fr', 'es', 'en'].includes(locale) ? locale : 'fr' })
  return {
    router,
    ...render(
      <I18nextProvider i18n={instance}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    ),
  }
}
