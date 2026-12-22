import { Inject, Injectable } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../database/supabase.provider.js';
import { ADMIN_ROLES, type AdminRole } from './roles.js';

export interface AdminProfile {
  id: string;
  role: AdminRole;
  isActive: boolean;
  displayName: string | null;
}

interface AdminProfileRow {
  id: string;
  role: string;
  is_active: boolean;
  display_name: string | null;
}

/** Lecture des profils d'administration (schéma private, service_role). */
@Injectable()
export class AdminProfilesService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  /** Profil lié à un compte Supabase Auth, ou null s'il n'existe pas. */
  async findByUserId(userId: string): Promise<AdminProfile | null> {
    const { data, error } = await this.supabase
      .schema('private')
      .from('admin_profiles')
      .select('id, role, is_active, display_name')
      .eq('user_id', userId)
      .maybeSingle<AdminProfileRow>();

    if (error) {
      // Message brut volontairement non propagé : le filtre global renvoie 500.
      throw new Error('Lecture du profil d’administration impossible');
    }
    if (!data || !(ADMIN_ROLES as readonly string[]).includes(data.role)) {
      return null;
    }
    return {
      id: data.id,
      role: data.role as AdminRole,
      isActive: data.is_active,
      displayName: data.display_name ?? null,
    };
  }
}
