import { reactRouter } from '@react-router/dev/vite'
import { defineConfig } from 'vite'

// React Router en mode framework : pré-rendu statique des pages publiques
// (décision A1 du 21/12/2026). Configuration : react-router.config.js.
export default defineConfig({
  plugins: [reactRouter()],
})
