import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { nowIso, pickTranslation, toHttpError, type Localized } from '../../common/editorial.js';
import type { Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { PagesService, type PageContent } from '../content/pages.service.js';

export interface InstitutionValue extends Localized {
  code: string;
  icon: string;
  label: string;
  description: string | null;
}

export interface GovernanceNode extends Localized {
  code: string;
  name: string;
  role: string | null;
  description: string | null;
  children: GovernanceNode[];
}

export interface AboutContent {
  /** Introduction de la page (page « a-propos ») ; null si non publiée. */
  intro: PageContent | null;
  /** Sections publiées (histoire, mission, vision, nature, gouvernance…). */
  sections: PageContent[];
  values: InstitutionValue[];
  /** Organes publiés, en arbre (un organe dont le parent n'est pas publié est omis). */
  governance: GovernanceNode[];
}

interface ValueRow {
  code: string;
  icon: string;
  value_translations: { locale: Locale; label: string; description: string | null }[];
}

export interface GovernanceRow {
  id: string;
  parent_id: string | null;
  code: string;
  governance_translations: {
    locale: Locale;
    name: string;
    role: string | null;
    description: string | null;
  }[];
}

/**
 * GET /about (cahier § 16.1, § 6.1) : uniquement des contenus publiés,
 * filtrés ici (service_role ignore la RLS, CLAUDE.md règle 2).
 */
@Injectable()
export class AboutService {
  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly pages: PagesService,
  ) {}

  async get(locale: Locale): Promise<AboutContent> {
    const [intro, sections, values, governance] = await Promise.all([
      this.pages.getBySlug('a-propos', locale).catch((error: unknown) => {
        if (error instanceof NotFoundException) return null;
        throw error;
      }),
      this.pages.listByType('about_section', locale),
      this.values(locale),
      this.governance(locale),
    ]);
    return { intro, sections, values, governance };
  }

  private async values(locale: Locale): Promise<InstitutionValue[]> {
    const { data, error } = await this.supabase
      .from('institution_values')
      .select('code, icon, value_translations(locale, label, description)')
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('sort_order', { ascending: true })
      .returns<ValueRow[]>();
    if (error) throw toHttpError(error);
    return (data ?? []).flatMap((row) => {
      const t = pickTranslation(row.value_translations, locale);
      if (!t) return [];
      return [
        {
          code: row.code,
          icon: row.icon,
          label: t.label,
          description: t.description,
          locale: t.locale,
          fallback: t.fallback,
        },
      ];
    });
  }

  private async governance(locale: Locale): Promise<GovernanceNode[]> {
    const { data, error } = await this.supabase
      .from('governance_bodies')
      .select('id, parent_id, code, governance_translations(locale, name, role, description)')
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('sort_order', { ascending: true })
      .returns<GovernanceRow[]>();
    if (error) throw toHttpError(error);
    return buildGovernanceTree(data ?? [], locale);
  }
}

/**
 * Arbre des organes publiés. Un organe sans texte, ou dont le parent n'est
 * pas dans la liste (non publié), est omis avec ses descendants : le public
 * ne voit jamais un organe rattaché à un parent invisible.
 */
export function buildGovernanceTree(rows: GovernanceRow[], locale: Locale): GovernanceNode[] {
  const nodes = new Map<string, GovernanceNode>();
  const parents = new Map<string, string | null>();
  for (const row of rows) {
    const t = pickTranslation(row.governance_translations, locale);
    if (!t) continue;
    nodes.set(row.id, {
      code: row.code,
      name: t.name,
      role: t.role,
      description: t.description,
      locale: t.locale,
      fallback: t.fallback,
      children: [],
    });
    parents.set(row.id, row.parent_id);
  }

  const roots: GovernanceNode[] = [];
  for (const [id, node] of nodes) {
    const parentId = parents.get(id) ?? null;
    if (parentId === null) roots.push(node);
    else nodes.get(parentId)?.children.push(node);
  }
  return roots;
}
