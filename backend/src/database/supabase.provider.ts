import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/** Jeton d'injection du client Supabase côté serveur. */
export const SUPABASE_CLIENT = Symbol('SUPABASE_CLIENT');

/**
 * Client Supabase du backend, avec la clé service_role.
 * - La clé ne quitte jamais le serveur (CLAUDE.md règles 3 et 4).
 * - service_role ignore la RLS : chaque service filtre lui-même le statut
 *   publié et sélectionne ses colonnes explicitement (règle 2).
 * - Aucune session n'est conservée : le client n'agit jamais au nom d'un
 *   utilisateur.
 */
export const supabaseProvider: Provider = {
  provide: SUPABASE_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): SupabaseClient =>
    createClient(
      config.getOrThrow<string>('SUPABASE_URL'),
      config.getOrThrow<string>('SUPABASE_SERVICE_ROLE_KEY'),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    ),
};
