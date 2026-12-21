import axios from 'axios'

/**
 * Client HTTP unique vers l'API NestJS (CLAUDE.md règle 3 : aucune donnée
 * métier lue directement dans Supabase depuis le navigateur).
 * L'en-tête Authorization sera ajouté par la couche d'authentification admin
 * (M7) ; aucun cookie n'est envoyé (withCredentials: false).
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 10000,
  withCredentials: false,
  headers: { Accept: 'application/json' },
})
