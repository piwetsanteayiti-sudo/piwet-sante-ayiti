import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';

export interface SocialLink {
  network: string;
  url: string;
}

export interface SiteSettings {
  siteName: string;
  defaultLocale: Locale;
  email: string;
  phones: string[];
  socialLinks: SocialLink[];
  /** Infolettre activée (NEWSLETTER_ENABLED, M8) : le site affiche alors le formulaire d'inscription. */
  newsletterEnabled: boolean;
}

interface SettingsRow {
  site_name: string;
  default_locale: Locale;
  email: string;
  phones: string[];
}

/** Paramètres publics du site et réseaux sociaux visibles. */
@Injectable()
export class SiteSettingsService {
  private readonly newsletterEnabled: boolean;

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    config: ConfigService,
  ) {
    this.newsletterEnabled = config.get<boolean>('NEWSLETTER_ENABLED') === true;
  }

  /**
   * Les paramètres du socle ne sont pas encore localisés : `locale` est
   * accepté pour respecter le contrat du § 16.1 (champs localisés à venir).
   */
  async get(_locale: Locale): Promise<SiteSettings> {
    const [settings, links] = await Promise.all([
      this.supabase
        .from('site_settings')
        .select('site_name, default_locale, email, phones')
        .eq('singleton', true)
        .maybeSingle<SettingsRow>(),
      // service_role ignore la RLS : le filtre « visible » est appliqué ici.
      this.supabase
        .from('social_links')
        .select('network, url')
        .eq('visible', true)
        .not('url', 'is', null)
        .order('sort_order', { ascending: true })
        .returns<SocialLink[]>(),
    ]);

    if (settings.error || links.error) {
      throw new Error('Lecture des paramètres du site impossible');
    }
    if (!settings.data) throw new NotFoundException('Paramètres du site introuvables');

    return {
      siteName: settings.data.site_name,
      defaultLocale: settings.data.default_locale,
      email: settings.data.email,
      phones: settings.data.phones,
      socialLinks: (links.data ?? []).filter((l) => l.url.startsWith('https://')),
      newsletterEnabled: this.newsletterEnabled,
    };
  }
}
