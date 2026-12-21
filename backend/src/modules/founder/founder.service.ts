import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  NOT_FOUND_MESSAGE,
  nowIso,
  pickTranslation,
  toHttpError,
  type Localized,
} from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';

export interface FounderContent extends Localized {
  fullName: string;
  /** Portrait officiel : null tant qu'il n'est pas fourni (module Média). */
  portrait: null;
  profileUrl: string | null;
  role: string;
  education: string[];
  shortBio: string | null;
  biography: string | null;
}

interface PublicFounderRow {
  full_name: string;
  profile_url: string | null;
  founder_translations: {
    locale: Locale;
    role: string;
    education: string[];
    short_bio: string | null;
    biography: string | null;
  }[];
}

/**
 * GET /founder (cahier § 16.1, § 6.2). Profil renvoyé seulement s'il est
 * publié ; sinon 404 (aujourd'hui : brouillon « À valider »).
 */
@Injectable()
export class FounderService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async get(locale: Locale): Promise<FounderContent> {
    const { data, error } = await this.supabase
      .from('founder_profile')
      .select('full_name, profile_url, founder_translations(locale, role, education, short_bio, biography)')
      .eq('singleton', true)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .maybeSingle<PublicFounderRow>();
    if (error) throw toHttpError(error);
    const t = data ? pickTranslation(data.founder_translations, locale) : null;
    if (!data || !t) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return {
      fullName: data.full_name,
      portrait: null,
      profileUrl: data.profile_url,
      role: t.role,
      education: t.education,
      shortBio: t.short_bio,
      biography: t.biography,
      locale: t.locale,
      fallback: t.fallback,
    };
  }
}
