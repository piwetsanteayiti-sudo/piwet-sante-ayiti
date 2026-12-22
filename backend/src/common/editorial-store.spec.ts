import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuditService } from '../modules/audit/audit.service.js';
import { EditorialStore, type EditorialRow } from './editorial-store.js';

/** Client Supabase minimal : lecture d'une ligne et enregistrement des mises à jour. */
function fakeClient(row: EditorialRow | null) {
  const updates: Record<string, unknown>[] = [];
  const chain = {
    select: () => chain,
    eq: () => chain,
    // Copie : comme la vraie base, chaque lecture renvoie un nouvel objet.
    maybeSingle: () => Promise.resolve({ data: row ? structuredClone(row) : null, error: null }),
    update: (values: Record<string, unknown>) => {
      updates.push(values);
      if (row) Object.assign(row, values);
      return { eq: () => Promise.resolve({ error: null }) };
    },
  };
  return { client: { from: () => chain } as unknown as SupabaseClient, updates };
}

const admin = { profileId: 'p-editor', userId: 'u', role: 'editor' as const };
const config = {
  table: 'pages',
  translationTable: 'page_translations',
  foreignKey: 'page_id',
  columns: 'id, status, published_at',
  translationColumns: 'locale, title',
  resource: 'pages',
};

describe('EditorialStore.setStatus', () => {
  let record: ReturnType<typeof vi.fn>;
  let audit: AuditService;

  beforeEach(() => {
    record = vi.fn().mockResolvedValue(undefined);
    audit = { record } as unknown as AuditService;
  });

  const draft = (translations: { locale: string }[]): EditorialRow => ({
    id: 'id-1',
    status: 'draft',
    published_at: null,
    page_translations: translations,
  });

  it('refuse de publier sans traduction française (409), sans rien écrire', async () => {
    const { client, updates } = fakeClient(draft([{ locale: 'ht' }]));
    const store = new EditorialStore(client, audit, config);
    await expect(store.setStatus(admin, 'id-1', 'published')).rejects.toBeInstanceOf(ConflictException);
    expect(updates).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });

  it('fixe published_at à la première publication seulement et audite le changement', async () => {
    const { client, updates } = fakeClient(draft([{ locale: 'fr' }]));
    const store = new EditorialStore(client, audit, config);

    await store.setStatus(admin, 'id-1', 'published');
    expect(updates[0]).toEqual({ status: 'published', published_at: expect.any(String) });
    expect(record).toHaveBeenCalledWith(admin, 'pages.status', 'pages', 'id-1', { from: 'draft', to: 'published' });

    await store.setStatus(admin, 'id-1', 'draft');
    await store.setStatus(admin, 'id-1', 'published');
    expect(updates[2]).toEqual({ status: 'published' });
  });

  it('publishedAt impose la date de parution (première publication ou republication) et figure dans l’audit', async () => {
    const { client, updates } = fakeClient({ ...draft([{ locale: 'fr' }]), published_at: '2026-01-01T00:00:00.000Z' });
    const store = new EditorialStore(client, audit, config);
    await store.setStatus(admin, 'id-1', 'published', undefined, { publishedAt: '2027-02-01T08:00:00.000Z' });
    expect(updates[0]).toEqual({ status: 'published', published_at: '2027-02-01T08:00:00.000Z' });
    expect(record).toHaveBeenCalledWith(admin, 'pages.status', 'pages', 'id-1', {
      from: 'draft',
      to: 'published',
      publishedAt: '2027-02-01T08:00:00.000Z',
    });
  });

  it('ne fait rien si le statut est déjà celui demandé', async () => {
    const { client, updates } = fakeClient({ ...draft([{ locale: 'fr' }]), status: 'published', published_at: 'x' });
    await new EditorialStore(client, audit, config).setStatus(admin, 'id-1', 'published');
    expect(updates).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });

  it('404 si le contenu n’existe pas', async () => {
    const { client } = fakeClient(null);
    await expect(new EditorialStore(client, audit, config).setStatus(admin, 'x', 'draft')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('EditorialStore.findPage : recherche et tri', () => {
  /** Enregistre les appels du constructeur de requêtes d'une liste. */
  function listClient() {
    const calls: [string, ...unknown[]][] = [];
    const chain: Record<string, (...args: unknown[]) => unknown> = {};
    for (const name of ['select', 'eq', 'ilike', 'order', 'range']) {
      chain[name] = (...args: unknown[]) => (calls.push([name, ...args]), chain);
    }
    chain.returns = () => Promise.resolve({ data: [], error: null, count: 0 });
    return { client: { from: () => chain } as unknown as SupabaseClient, calls };
  }
  const audit = { record: vi.fn() } as unknown as AuditService;

  it('recherche par motif ILIKE échappé (%, _ et \\ littéraux), en paramètre lié', async () => {
    const { client, calls } = listClient();
    await new EditorialStore(client, audit, config).findPage(1, 20, undefined, { q: '  50%_a\\b ' });
    expect(calls).toContainEqual(['ilike', 'slug', '%50\\%\\_a\\\\b%']);
  });

  it('colonne de recherche propre au contenu ; recherche vide ignorée', async () => {
    const { client, calls } = listClient();
    await new EditorialStore(client, audit, { ...config, searchColumn: 'route' }).findPage(1, 20, undefined, { q: 'menu' });
    expect(calls).toContainEqual(['ilike', 'route', '%menu%']);
    const empty = listClient();
    await new EditorialStore(empty.client, audit, config).findPage(1, 20, undefined, { q: '   ' });
    expect(empty.calls.some(([name]) => name === 'ilike')).toBe(false);
  });

  it('trie sur une colonne autorisée, puis par id (ordre stable)', async () => {
    const { client, calls } = listClient();
    await new EditorialStore(client, audit, config).findPage(2, 10, 'draft', { sort: 'updated_at', order: 'desc' });
    expect(calls.filter(([name]) => name === 'order')).toEqual([
      ['order', 'updated_at', { ascending: false }],
      ['order', 'id', { ascending: true }],
    ]);
    expect(calls).toContainEqual(['range', 10, 19]);
  });

  it('refuse (400) un tri sur une colonne que le contenu n’a pas', async () => {
    const { client } = listClient();
    const store = new EditorialStore(client, audit, { ...config, sortable: ['updated_at', 'slug'] });
    await expect(store.findPage(1, 20, undefined, { sort: 'sort_order' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('EditorialStore : table sans published_at (navigation)', () => {
  it('publie sans écrire published_at', async () => {
    const { client, updates } = fakeClient({ id: 'id-1', status: 'draft', published_at: null, page_translations: [{ locale: 'fr' }] });
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    await new EditorialStore(client, audit, { ...config, hasPublishedAt: false }).setStatus(admin, 'id-1', 'published');
    expect(updates).toEqual([{ status: 'published' }]);
  });
});
