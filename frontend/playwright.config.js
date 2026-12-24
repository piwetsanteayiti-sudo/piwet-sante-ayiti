import { defineConfig, devices } from '@playwright/test'

/**
 * Tests de bout en bout (recette, cahier § 20) : parcours dans un vrai
 * navigateur, sur un site déjà construit et servi.
 *
 * Environnement attendu (jamais la production) :
 *   1. API de démo avec un jeu d'essai :  npm run dev:demo -- --api-only
 *   2. site construit contre cette API :  VITE_API_URL=http://127.0.0.1:3999/api/v1 npm run build
 *   3. site servi (ex. vercel-like local), adresse dans E2E_BASE_URL.
 *
 *   E2E_BASE_URL=http://localhost:4300 npm run test:e2e
 *
 * Navigateur : Chrome installé sur le poste (aucun téléchargement), ou celui
 * indiqué par E2E_CHROME_PATH.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.js',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4300',
    trace: 'retain-on-failure',
    locale: 'fr-FR',
  },
  projects: [
    {
      name: 'chrome-bureau',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        ...(process.env.E2E_CHROME_PATH
          ? { launchOptions: { executablePath: process.env.E2E_CHROME_PATH } }
          : { channel: 'chrome' }),
      },
    },
  ],
})
