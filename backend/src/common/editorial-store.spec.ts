import { ConflictException, NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuditService } from '../modules/audit/audit.service.js';
import { EditorialStore, type EditorialRow } from './editorial-store.js';

/** Client Supabase minimal : lecture d'une ligne et enregistrement des mises à jour. */
function fakeClient(row: EditorialRow | null) {
  const updates: Record<string, unknown>[] = [];
  const deletes: string[] = [];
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
    delete: () => ({ eq: (_: string, id: string) => (deletes.push(id), Promise.resolve({ error: null })) }),
  };
  return { client: { from: () => chain } as unknown as SupabaseClient, updates, deletes };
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

describe('EditorialStore.remove', () => {
  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  beforeEach(() => record.mockClear());

  it('supprime un contenu jamais publié et audite la suppression', async () => {
    const { client, deletes } = fakeClient({ id: 'id-1', status: 'draft', published_at: null });
    await new EditorialStore(client, audit, config).remove(admin, 'id-1');
    expect(deletes).toEqual(['id-1']);
    expect(record).toHaveBeenCalledWith(admin, 'pages.delete', 'pages', 'id-1');
  });

  it('refuse (409) un contenu déjà publié, même redevenu brouillon, sans rien supprimer', async () => {
    for (const status of ['published', 'draft', 'archived'] as const) {
      const { client, deletes } = fakeClient({ id: 'id-1', status, published_at: '2026-01-01T00:00:00.000Z' });
      await expect(new EditorialStore(client, audit, config).remove(admin, 'id-1')).rejects.toBeInstanceOf(ConflictException);
      expect(deletes).toEqual([]);
    }
    expect(record).not.toHaveBeenCalled();
  });

  it('404 si le contenu n’existe pas', async () => {
    const { client } = fakeClient(null);
    await expect(new EditorialStore(client, audit, config).remove(admin, 'x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
