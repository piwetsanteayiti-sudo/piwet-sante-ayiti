import { NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuditService } from '../modules/audit/audit.service.js';
import { CatalogAdmin, CatalogReader, type CatalogConfig } from './catalog.js';

const config: CatalogConfig = {
  table: 'services',
  translationTable: 'service_translations',
  foreignKey: 'service_id',
  labelColumn: 'title',
  resource: 'services',
};

/** Client minimal : enregistre la sélection, les filtres et les écritures. */
function fakeClient(result: unknown) {
  const calls: { select?: string; filters: [string, string, unknown][]; order?: string; upsert?: Record<string, unknown> } = {
    filters: [],
  };
  const chain = {
    select: (columns: string) => ((calls.select = columns), chain),
    eq: (column: string, value: unknown) => (calls.filters.push(['eq', column, value]), chain),
    lte: (column: string, value: unknown) => (calls.filters.push(['lte', column, value]), chain),
    order: (column: string) => ((calls.order = column), chain),
    returns: () => Promise.resolve({ data: result, error: null }),
    maybeSingle: () => Promise.resolve({ data: structuredClone(result), error: null }),
    upsert: (values: Record<string, unknown>) => ((calls.upsert = values), Promise.resolve({ error: null })),
  };
  return { client: { from: () => chain } as unknown as SupabaseClient, calls };
}

const tr = (locale: string, label: string) => ({ locale, label, short_description: `${label} (court)` });

describe('CatalogReader', () => {
  it('liste : colonnes explicites, filtres de publication, ordre éditorial', async () => {
    const { client, calls } = fakeClient([{ slug: 'conseil', icon: 'consulting', translations: [tr('fr', 'Conseil')] }]);
    const result = await new CatalogReader(client, config).list('fr');

    expect(calls.select).toBe('slug, icon, translations:service_translations(locale, label:title, short_description)');
    expect(calls.filters).toEqual([
      ['eq', 'status', 'published'],
      ['lte', 'published_at', expect.any(String)],
    ]);
    expect(calls.order).toBe('sort_order');
    expect(result).toEqual([
      { slug: 'conseil', icon: 'consulting', label: 'Conseil', shortDescription: 'Conseil (court)', locale: 'fr', fallback: false },
    ]);
  });

  it('liste : repli sur le français, élément sans texte ignoré', async () => {
    const { client } = fakeClient([
      { slug: 'a', icon: 'training', translations: [tr('fr', 'A'), tr('ht', 'A ht')] },
      { slug: 'b', icon: 'training', translations: [tr('fr', 'B')] },
      { slug: 'c', icon: 'training', translations: [tr('es', 'C')] },
    ]);
    const result = await new CatalogReader(client, config).list('ht');
    expect(result.map((e) => [e.slug, e.label, e.fallback])).toEqual([
      ['a', 'A ht', false],
      ['b', 'B', true],
    ]);
  });

  it('fiche : champs détaillés et filtre sur le slug', async () => {
    const { client, calls } = fakeClient({
      slug: 'conseil',
      icon: 'consulting',
      translations: [{ ...tr('fr', 'Conseil'), description: '<p>Détail</p>', seo_title: 'SEO', seo_description: null }],
    });
    const detail = await new CatalogReader(client, config).getBySlug('conseil', 'en');

    expect(calls.select).toContain('description, seo_title, seo_description');
    expect(calls.filters[0]).toEqual(['eq', 'slug', 'conseil']);
    expect(detail).toMatchObject({ label: 'Conseil', description: '<p>Détail</p>', seoTitle: 'SEO', locale: 'fr', fallback: true });
  });

  it('fiche absente, non publiée ou sans texte affichable → 404', async () => {
    await expect(new CatalogReader(fakeClient(null).client, config).getBySlug('x', 'fr')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const untranslated = fakeClient({ slug: 'x', icon: 'training', translations: [tr('es', 'X')] });
    await expect(new CatalogReader(untranslated.client, config).getBySlug('x', 'fr')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('CatalogAdmin.translate', () => {
  it('écrit le libellé dans sa colonne et assainit la description détaillée', async () => {
    const row = { id: 'id-1', slug: 's', icon: 'training', sort_order: 1, status: 'draft', published_at: null, updated_at: 'x', service_translations: [] };
    const { client, calls } = fakeClient(row);
    const record = vi.fn().mockResolvedValue(undefined);
    const audit = { record } as unknown as AuditService;
    const admin = { profileId: 'p', userId: 'u', role: 'translator' as const };

    await new CatalogAdmin(client, audit, config).translate(admin, 'id-1', 'ht', {
      label: '  Fòmasyon  ',
      description: '<p>Tèks<script>alert(1)</script><a href="javascript:x()">lyen</a></p>',
    });

    expect(calls.upsert).toEqual({
      title: 'Fòmasyon',
      short_description: null,
      description: '<p>Tèks<a rel="noopener noreferrer" target="_blank">lyen</a></p>',
      seo_title: null,
      seo_description: null,
      service_id: 'id-1',
      locale: 'ht',
    });
    expect(record).toHaveBeenCalledWith(admin, 'services.translate', 'services', 'id-1', {
      locale: 'ht',
      fields: ['title', 'short_description', 'description', 'seo_title', 'seo_description'],
    });
  });
});

describe('Catalogue simple (partenariats)', () => {
  const simple: CatalogConfig = {
    table: 'partnership_types',
    translationTable: 'partnership_translations',
    foreignKey: 'type_id',
    labelColumn: 'name',
    resource: 'partnership_type',
    variant: 'simple',
  };

  it('liste : la description courte est lue sous l’alias short_description', async () => {
    const { client, calls } = fakeClient([
      { slug: 'secteur-prive', icon: 'private-sector', translations: [{ locale: 'fr', label: 'Secteur privé', short_description: 'Entreprises.' }] },
    ]);
    const result = await new CatalogReader(client, simple).list('fr');
    expect(calls.select).toBe('slug, icon, translations:partnership_translations(locale, label:name, short_description:description)');
    expect(result[0]).toMatchObject({ label: 'Secteur privé', shortDescription: 'Entreprises.' });
  });

  it('traduction : libellé et description en texte brut rognés, sans champ SEO ; vide → null', async () => {
    const row = { id: 'id-2', slug: 's', icon: 'hospitals', sort_order: 1, status: 'draft', published_at: null, updated_at: 'x', partnership_translations: [] };
    const { client, calls } = fakeClient(row);
    const record = vi.fn().mockResolvedValue(undefined);
    const audit = { record } as unknown as AuditService;
    const admin = { profileId: 'p', userId: 'u', role: 'editor' as const };
    const catalog = new CatalogAdmin(client, audit, simple);

    await catalog.translate(admin, 'id-2', 'es', { label: ' Hospitales ', description: '  <b>Centros</b> de salud  ' });
    expect(calls.upsert).toEqual({ name: 'Hospitales', description: '<b>Centros</b> de salud', type_id: 'id-2', locale: 'es' });

    await catalog.translate(admin, 'id-2', 'es', { label: 'Hospitales', description: '   ' });
    expect(calls.upsert).toMatchObject({ description: null });
    expect(record).toHaveBeenLastCalledWith(admin, 'partnership_type.translate', 'partnership_type', 'id-2', {
      locale: 'es',
      fields: ['name', 'description'],
    });
  });
});
