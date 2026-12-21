import { randomUUID } from 'node:crypto';
import type { FakeResult, RecordedQuery } from './fake-supabase.js';

/**
 * Base en mémoire pour les tests e2e : applique réellement les filtres
 * (eq, lte, not is null), l'ordre, la pagination, les sélections imbriquées
 * de traductions et les écritures (insert, update, upsert), avec quelques
 * contraintes d'unicité. Suffisant pour vérifier les règles de l'API
 * (statut publié, rôles, audit) sans vraie base.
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
          for (const row of matched) Object.assign(row, query.payload, { updated_at: new Date().toISOString() });
          return matched;
        });
      case 'upsert':
        return this.write(query, () => [this.upsert(query)]);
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
    const row: Row = { id: randomUUID(), created_at: now, updated_at: now, ...payload };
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
      if (this.rows(table).some((r) => r !== row && keys.every((k) => r[k] === row[k]))) {
        throw { code: '23505', message: 'duplicate key value violates unique constraint' };
      }
    }
  }

  private match(query: RecordedQuery): Row[] {
    return this.rows(query.table).filter((row) =>
      query.filters.every(([op, column, value]) => {
        const actual = row[column];
        if (op === 'eq') return actual === value;
        if (op === 'lte') return actual !== null && actual !== undefined && String(actual as string) <= String(value as string);
        if (op === 'not.is') return actual !== null && actual !== undefined;
        return true;
      }),
    );
  }

  private select(query: RecordedQuery): FakeResult {
    let rows = this.match(query);
    for (const [column, ascending] of [...query.order].reverse()) {
      rows = [...rows].sort((a, b) => {
        const diff = Number(a[column] ?? 0) - Number(b[column] ?? 0);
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
