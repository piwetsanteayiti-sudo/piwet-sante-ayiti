import { defineConfig } from 'vitest/config'

// Tests de composants (jsdom). Le plugin React Router n'est pas chargé ici :
// les composants sont testés avec un routeur en mémoire.
export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.{js,jsx}', 'scripts/**/*.test.{js,mjs}'],
    env: { VITE_API_URL: 'http://api.test/api/v1', VITE_SITE_URL: 'https://site.test' },
  },
})
