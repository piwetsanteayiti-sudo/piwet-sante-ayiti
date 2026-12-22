import { randomUUID } from 'node:crypto';
import type { FakeResult, RecordedQuery } from './fake-supabase.js';

/**
 * Base en mémoire pour les tests e2e : applique réellement les filtres
 * (eq, neq, lte, in, not is null), l'ordre, la pagination, les sélections
 * imbriquées de traductions et les écritures (insert, update, upsert,
 * delete), avec quelques contraintes d'unicité, les clés étrangères RESTRICT
 * des médias, le garde-fou de publication et les deux fonctions SQL du
 * catalogue (0006). Suffisant pour vérifier les règles de l'API (statut
 * publié, rôles, audit) sans vraie base ; les contraintes SQL elles-mêmes
 * sont testées sur PostgreSQL.
 */
export type Row = Record<string, unknown>;

/** Table de traduction → colonne qui pointe vers le contenu parent. */
const RELATIONS: Record<string, string> = {
  navigation_translations: 'item_id',
  page_translations: 'page_id',
  value_translations: 'value_id',
  governance_translations: 'body_id',
  founder_translations: 'founder_id',
  expertise_translations: 'domain_id',
  service_translations: 'service_id',
  publication_translations: 'publication_id',
  partnership_translations: 'type_id',
  partnership_axis_translations: 'axis_id',
  news_translations: 'news_id',
};

/** Valeurs par défaut des colonnes (DEFAULT de la migration) utiles aux tests. */
const DEFAULTS: Record<string, () => Row> = {
  contact_messages: () => ({
    reference: `C-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
    status: 'new',
    handled_at: null,
    handled_by: null,
    internal_notes: null,
  }),
};

/** Clés étrangères ON DELETE RESTRICT simulées (code 23503). */
const RESTRICT: Record<string, [string, string][]> = {
  media_assets: [
    ['publications', 'pdf_id'],
    ['publications', 'cover_id'],
    ['expertise_domains', 'image_id'],
    ['founder_profile', 'portrait_id'],
    ['news', 'cover_id'],
  ],
};

/** Colonnes uniques simulées (code 23505 en cas de doublon). */
const UNIQUE: Record<string, string[][]> = {
  pages: [['slug']],
  expertise_domains: [['slug']],
  services: [['slug']],
  expertise_translations: [['domain_id', 'locale']],
  service_translations: [['service_id', 'locale']],
  institution_values: [['code']],
  governance_bodies: [['code']],
  page_translations: [['page_id', 'locale']],
  value_translations: [['value_id', 'locale']],
  governance_translations: [['body_id', 'locale']],
  founder_translations: [['founder_id', 'locale']],
  publications: [['slug']],
  publication_translations: [['publication_id', 'locale']],
  media_assets: [['bucket', 'path']],
  partnership_types: [['slug']],
  partnership_axes: [['slug']],
  partnership_translations: [['type_id', 'locale']],
  partnership_axis_translations: [['axis_id', 'locale']],
  contact_messages: [['reference']],
  news: [['slug']],
  news_translations: [['news_id', 'locale']],
};

export class MemoryDb {
  constructor(readonly tables: Record<string, Row[]> = {}) {}

  /** Erreur forcée pour la prochaine requête sur une table (ex. audit). */
  failNext = new Set<string>();

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  resolve = (query: RecordedQuery): FakeResult => {
    if (this.failNext.delete(query.table)) {
      return { data: null, error: { code: 'XX000', message: 'relation "secret" violates…' } };
    }
    switch (query.op) {
      case 'insert':
        return this.write(query, () => [this.insert(query.table, query.payload!)]);
      case 'update':
        return this.write(query, () => {
          const matched = this.match(query);
          for (const row of matched) {
            if (query.table === 'publications') this.assertPublishable({ ...row, ...query.payload });
            if (query.table === 'news') this.assertNewsPublishable({ ...row, ...query.payload });
            this.assertUnique(query.table, { ...row, ...query.payload, __self: row });
            Object.assign(row, query.payload, { updated_at: new Date().toISOString() });
          }
          return matched;
        });
      case 'upsert':
        return this.write(query, () => [this.upsert(query)]);
      case 'delete':
        return this.write(query, () => this.remove(query));
      case 'rpc':
        return this.rpc(query);
      default:
        return this.select(query);
    }
  };

  private write(query: RecordedQuery, apply: () => Row[]): FakeResult {
    try {
      const rows = apply();
      return this.shape(query, rows.map((r) => this.project(r, query.columns)));
    } catch (error) {
      return { data: null, error };
    }
  }

  private insert(table: string, payload: Row): Row {
    const now = new Date().toISOString();
    const row: Row = { id: randomUUID(), created_at: now, updated_at: now, ...DEFAULTS[table]?.(), ...payload };
    this.assertUnique(table, row);
    this.rows(table).push(row);
    return row;
  }

  private upsert(query: RecordedQuery): Row {
    const keys = query.onConflict?.split(',') ?? ['id'];
    const existing = this.rows(query.table).find((r) => keys.every((k) => r[k] === query.payload![k]));
    if (!existing) return this.insert(query.table, query.payload!);
    Object.assign(existing, query.payload, { updated_at: new Date().toISOString() });
    return existing;
  }

  private assertUnique(table: string, row: Row): void {
    for (const keys of UNIQUE[table] ?? []) {
      const self = (row.__self as Row | undefined) ?? row;
      if (this.rows(table).some((r) => r !== self && keys.every((k) => r[k] === row[k]))) {
        throw { code: '23505', message: 'duplicate key value violates unique constraint' };
      }
    }
  }

  private remove(query: RecordedQuery): Row[] {
    const matched = this.match(query);
    for (const row of matched) {
      for (const [table, column] of RESTRICT[query.table] ?? []) {
        if (this.rows(table).some((r) => r[column] === row.id)) {
          throw { code: '23503', message: 'update or delete violates foreign key constraint' };
        }
      }
    }
    this.tables[query.table] = this.rows(query.table).filter((row) => !matched.includes(row));
    return matched;
  }

  /**
   * Garde-fou de 0006 (private.check_publication_publishable) : publication
   * refusée sans PDF public, avec une couverture privée ou sans titre FR.
   */
  private assertPublishable(row: Row): void {
    if (row.status !== 'published') return;
    const media = (id: unknown) => this.rows('media_assets').find((m) => m.id === id);
    const pdf = media(row.pdf_id);
    const cover = row.cover_id ? media(row.cover_id) : null;
    const fr = this.rows('publication_translations').some((t) => t.publication_id === row.id && t.locale === 'fr');
    if (!pdf || pdf.bucket !== 'public-publications' || (cover && cover.bucket !== 'public-site-media') || !fr) {
      throw { code: '23514', message: 'publication : PDF absent du bucket public-publications' };
    }
  }

  /**
   * Garde-fou de 0008 (private.check_news_publishable) : actualité publiée
   * refusée sans titre FR ou avec une couverture hors de public-site-media.
   */
  private assertNewsPublishable(row: Row): void {
    if (row.status !== 'published') return;
    const cover = row.cover_id ? this.rows('media_assets').find((m) => m.id === row.cover_id) : null;
    const fr = this.rows('news_translations').some((t) => t.news_id === row.id && t.locale === 'fr');
    if ((row.cover_id && cover?.bucket !== 'public-site-media') || !fr) {
      throw { code: '23514', message: 'actualité : traduction française requise' };
    }
  }

  /** Fonctions SQL du catalogue (0006), simplifiées mais avec les mêmes règles. */
  private rpc(query: RecordedQuery): FakeResult {
    const now = new Date().toISOString();
    const published = this.rows('publications').filter(
      (p) => p.status === 'published' && typeof p.published_at === 'string' && p.published_at <= now,
    );
    const year = (p: Row) => Number(String(p.publication_date).slice(0, 4));
    if (query.table === 'publication_facets') {
      const count = (key: (p: Row) => string) => {
        const totals = new Map<string, number>();
        for (const p of published) totals.set(key(p), (totals.get(key(p)) ?? 0) + 1);
        return [...totals].map(([value, total]) => ({ value, total }));
      };
      return {
        data: [
          ...count((p) => String(p.type)).map((f) => ({ facet: 'type', ...f })),
          ...count((p) => String(year(p))).map((f) => ({ facet: 'year', ...f })),
        ],
        error: null,
      };
    }
    if (query.table !== 'search_publications') throw new Error(`Fonction inconnue : ${query.table}`);
    const { p_q, p_type, p_year, p_limit, p_offset } = query.payload as Record<string, string | number | null>;
    const fold = (v: unknown) => (typeof v === 'string' ? v : '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = fold(p_q).trim();
    const titles = (p: Row) => this.rows('publication_translations').filter((t) => t.publication_id === p.id).map((t) => t.title);
    const matches = published
      .filter((p) => !p_type || p.type === p_type)
      .filter((p) => !p_year || year(p) === p_year)
      .filter((p) => !q || [p.authors, ...((p.keywords as string[]) ?? []), ...titles(p)].some((v) => fold(v).includes(q)))
      .sort((a, b) => String(b.publication_date).localeCompare(String(a.publication_date)));
    const limit = Math.min(Math.max(Number(p_limit ?? 6), 1), 50);
    const offset = Math.max(Number(p_offset ?? 0), 0);
    return {
      data: matches.slice(offset, offset + limit).map((p) => ({ id: p.id, total_count: matches.length })),
      error: null,
    };
  }

  private match(query: RecordedQuery): Row[] {
    return this.rows(query.table).filter((row) =>
      (query.inFilters ?? []).every(([column, values]) => values.includes(row[column])) &&
      query.filters.every(([op, column, value]) => {
        const actual = row[column];
        if (op === 'eq') return actual === value;
        if (op === 'lte') return actual !== null && actual !== undefined && String(actual as string) <= String(value as string);
        if (op === 'neq') return actual !== value;
        if (op === 'not.is') return actual !== null && actual !== undefined;
        throw new Error(`Filtre non simulé : ${op}`);
      }),
    );
  }

  private select(query: RecordedQuery): FakeResult {
    let rows = this.match(query);
    for (const [column, ascending] of [...query.order].reverse()) {
      rows = [...rows].sort((a, b) => {
        const [x, y] = [a[column], b[column]];
        const diff =
          typeof x === 'string' || typeof y === 'string'
            ? (typeof x === 'string' ? x : '').localeCompare(typeof y === 'string' ? y : '')
            : Number(x ?? 0) - Number(y ?? 0);
        return ascending ? diff : -diff;
      });
    }
    const total = rows.length;
    if (query.range) rows = rows.slice(query.range[0], query.range[1] + 1);
    const result = this.shape(query, rows.map((r) => this.project(r, query.columns)));
    return query.count ? { ...result, count: total } : result;
  }

  private shape(query: RecordedQuery, rows: Row[]): FakeResult {
    if (query.single === 'maybe') return { data: rows[0] ?? null, error: null };
    if (query.single === 'one') {
      return rows.length === 1
        ? { data: rows[0], error: null }
        : { data: null, error: { code: 'PGRST116', message: 'not one row' } };
    }
    return { data: rows, error: null };
  }

  /**
   * Projection « col1, alias:col2, relation(colA), alias:relation(colB) »
   * comme PostgREST (alias facultatifs).
   */
  private project(row: Row, columns: string | undefined): Row {
    if (!columns) return { ...row };
    const out: Row = {};
    const nested = /(?:(\w+):)?(\w+)\(([^)]*)\)/g;
    for (const [, alias, relation, inner] of columns.matchAll(nested)) {
      const fk = RELATIONS[relation];
      if (!fk) throw new Error(`Relation inconnue : ${relation}`);
      out[alias ?? relation] = this.rows(relation)
        .filter((child) => child[fk] === row.id)
        .map((child) => this.project(child, inner));
    }
    for (const column of columns.replace(nested, '').split(',').map((c) => c.trim()).filter(Boolean)) {
      if (column === '*') throw new Error('select(*) interdit dans ce projet');
      const [alias, source] = column.includes(':') ? column.split(':') : [column, column];
      out[alias] = row[source] ?? null;
    }
    return out;
  }
}
