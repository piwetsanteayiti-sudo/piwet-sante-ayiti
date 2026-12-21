import { Inject, Injectable, Logger } from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { localeFallbackChain, type Locale } from '../../common/locale.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';

export interface NavigationEntry {
  /** Chemin sans préfixe de langue ; null pour un menu de regroupement. */
  route: string | null;
  label: string;
  /** Langue effective du libellé. */
  locale: Locale;
  /** true si le libellé n'est pas dans la langue demandée. */
  fallback: boolean;
  children: NavigationEntry[];
}

interface NavigationRow {
  id: string;
  parent_id: string | null;
  route: string | null;
  sort_order: number;
  navigation_translations: { locale: Locale; label: string }[];
}

/** Menu public : entrées publiées et visibles, libellés dans la langue demandée. */
@Injectable()
export class NavigationService {
  private readonly logger = new Logger(NavigationService.name);

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async list(locale: Locale): Promise<NavigationEntry[]> {
    // service_role ignore la RLS : statut publié et visibilité filtrés ici.
    const { data, error } = await this.supabase
      .from('navigation_items')
      .select('id, parent_id, route, sort_order, navigation_translations(locale, label)')
      .eq('status', 'published')
      .eq('visible', true)
      .order('sort_order', { ascending: true })
      .returns<NavigationRow[]>();

    if (error) throw new Error('Lecture de la navigation impossible');
    return buildNavigationTree(data ?? [], locale, (route) =>
      this.logger.warn(`Entrée de navigation sans libellé ignorée : ${route ?? '(groupe)'}`),
    );
  }
}

/**
 * Construit l'arbre du menu. Chaque libellé suit l'ordre : langue demandée,
 * langue par défaut, puis français. Une entrée sans aucun libellé est
 * ignorée (et ses enfants avec elle).
 */
export function buildNavigationTree(
  rows: NavigationRow[],
  locale: Locale,
  onMissingLabel: (route: string | null) => void = () => {},
): NavigationEntry[] {
  const chain = localeFallbackChain(locale);
  const entries = new Map<string, NavigationEntry & { parentId: string | null }>();

  for (const row of rows) {
    const translation = chain
      .map((l) => row.navigation_translations.find((t) => t.locale === l))
      .find(Boolean);
    if (!translation) {
      onMissingLabel(row.route);
      continue;
    }
    entries.set(row.id, {
      route: row.route,
      label: translation.label,
      locale: translation.locale,
      fallback: translation.locale !== locale,
      children: [],
      parentId: row.parent_id,
    });
  }

  const roots: NavigationEntry[] = [];
  for (const { parentId, ...entry } of entries.values()) {
    if (parentId === null) {
      roots.push(entry);
    } else {
      entries.get(parentId)?.children.push(entry);
    }
  }
  return roots;
}
