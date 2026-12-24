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
  navigation_items: () => ({ parent_id: null, route: null, sort_order: 0, visible: true }),
  admin_profiles: () => ({ is_active: true, display_name: null }),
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
  mfa_recovery_codes: [['profile_id', 'code_hash']],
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
  navigation_items: [['route']],
  navigation_translations: [['item_id', 'locale']],
  admin_profiles: [['user_id']],
  social_links: [['network']],
};

/**
 * Contenus administrables des fonctions de 0009 (admin_content_counts,
 * translation_gaps) : ressource → table, table des traductions et colonne
 * d'identifiant lisible.
 */
const ADMIN_RESOURCES: [string, string, string, string | null][] = [
  ['pages', 'pages', 'page_translations', 'slug'],
  ['about_values', 'institution_values', 'value_translations', 'code'],
  ['about_governance', 'governance_bodies', 'governance_translations', 'code'],
  ['navigation', 'navigation_items', 'navigation_translations', 'route'],
  ['expertise', 'expertise_domains', 'expertise_translations', 'slug'],
  ['services', 'services', 'service_translations', 'slug'],
  ['publications', 'publications', 'publication_translations', 'slug'],
  ['news', 'news', 'news_translations', 'slug'],
  ['partnership_types', 'partnership_types', 'partnership_translations', 'slug'],
  ['partnership_axes', 'partnership_axes', 'partnership_axis_translations', 'slug'],
  ['founder', 'founder_profile', 'founder_translations', null],
];
const ALL_LOCALES = ['ht', 'fr', 'es', 'en'];

/** Valeur textuelle d'une colonne (chaîne vide si absente ou non textuelle). */
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Motif ILIKE (avec \\ comme caractère d'échappement) → expression régulière. */
function likeToRegExp(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\' && i + 1 < pattern.length) source += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    else if (c === '%') source += '.*';
    else if (c === '_') source += '.';
    else source += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`, 'is');
}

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
        return this.write(query, () => {
          const payloads = query.rows ?? [query.payload!];
          return payloads.map((payload) => this.insert(query.table, payload));
        });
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

  /** Fonctions SQL du catalogue (0006) et de l'administration (0009), simplifiées mais avec les mêmes règles. */
  private rpc(query: RecordedQuery): FakeResult {
    if (query.schema === 'private') return this.adminRpc(query);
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
    if (query.table === 'search_site') return this.searchSite(query);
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

  /**
   * public.search_site (0010), simplifiée : contenus publiés et parus, pages
   * à route publique seulement, traduction de la langue demandée sinon
   * française ; chaque mot (sans accents ni casse) doit figurer dans le
   * titre, le résumé ou le corps (ou, pour une publication, les auteurs et
   * mots-clés) ; « -mot » exclut ; limit borné à 1..20. Pas de racines ni de
   * classement fin : ceux-là sont testés sur PostgreSQL.
   */
  private searchSite(query: RecordedQuery): FakeResult {
    const { p_q, p_locale, p_type, p_limit, p_offset } = (query.payload ?? {}) as Record<string, unknown>;
    const fold = (v: unknown) => text(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const words = fold(p_q).slice(0, 100).split(/\s+/).filter(Boolean);
    const include = words.filter((w) => !w.startsWith('-'));
    const exclude = words.filter((w) => w.startsWith('-') && w.length > 1).map((w) => w.slice(1));
    const loc = ALL_LOCALES.includes(text(p_locale)) ? text(p_locale) : 'fr';
    const now = new Date().toISOString();
    const sources: [string, string, string, string, string, string][] = [
      ['page', 'pages', 'page_translations', 'title', 'summary', 'body'],
      ['expertise', 'expertise_domains', 'expertise_translations', 'name', 'short_description', 'description'],
      ['service', 'services', 'service_translations', 'title', 'short_description', 'description'],
      ['publication', 'publications', 'publication_translations', 'title', 'summary', 'description'],
      ['news', 'news', 'news_translations', 'title', 'summary', 'body'],
    ];
    const found: Row[] = [];
    if (fold(p_q).trim().length >= 2 && include.length > 0) {
      for (const [type, table, translations, title, summary, body] of sources) {
        const fk = RELATIONS[translations];
        for (const c of this.rows(table)) {
          if (c.status !== 'published' || typeof c.published_at !== 'string' || c.published_at > now) continue;
          if (type === 'page' && !['home', 'about', 'about_section'].includes(text(c.page_type))) continue;
          const all = this.rows(translations).filter((t) => t[fk] === c.id);
          const t = all.find((x) => x.locale === loc) ?? all.find((x) => x.locale === 'fr');
          if (!t) continue;
          const haystack = fold([t[title], t[summary], text(t[body]).replace(/<[^>]*>/g, ' ')].join(' '));
          const extra = type === 'publication' ? fold([c.authors, ...((c.keywords as string[]) ?? [])].join(' ')) : '';
          const has = (w: string) => haystack.includes(w) || extra.includes(w);
          if (!include.every(has) || exclude.some(has)) continue;
          const excerpt = text(t[summary]).trim() || text(t[body]).replace(/<[^>]*>/g, ' ');
          found.push({
            type,
            slug: c.slug,
            pageType: type === 'page' ? c.page_type : null,
            locale: t.locale,
            title: t[title],
            excerpt: excerpt.replace(/\s+/g, ' ').trim().slice(0, 400),
            date: text(c.published_at),
          });
        }
      }
    }
    const counts: Record<string, number> = {};
    for (const f of found) counts[text(f.type)] = (counts[text(f.type)] ?? 0) + 1;
    const filtered = found
      .filter((f) => !p_type || f.type === p_type)
      .sort((a, b) => text(b.date).localeCompare(text(a.date)) || text(a.slug).localeCompare(text(b.slug)));
    const limit = Math.min(Math.max(Number(p_limit ?? 10), 1), 20);
    const offset = Math.max(Number(p_offset ?? 0), 0);
    return {
      data: {
        total: filtered.length,
        counts,
        results: filtered.slice(offset, offset + limit).map(({ date: _date, ...r }) => r),
      },
      error: null,
    };
  }

  /**
   * Fonctions de l'infolettre (0013), mêmes règles : 'send' / 'skip' pour
   * l'inscription (adresse confirmée, envoi de moins d'une heure, plafond
   * quotidien), 'ok' / 'invalid' pour la confirmation et le désabonnement.
   * Les contraintes CHECK sont vérifiées sur l'empreinte des jetons.
   */
  private newsletterRpc(fn: string, params: Record<string, unknown>): FakeResult {
    const rows = this.rows('newsletter_subscribers');
    const now = Date.now();
    const iso = (t: number) => new Date(t).toISOString();
    const isHash = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
    if (fn === 'newsletter_subscribe') {
      const email = text(params.p_email).trim().toLowerCase();
      if (!isHash(params.p_confirm_hash) || !isHash(params.p_unsubscribe_hash)) {
        return { data: null, error: { code: '23514', message: 'check constraint' } };
      }
      const current = rows.find((r) => r.email === email);
      if (current?.status === 'confirmed') return { data: 'skip', error: null };
      if (current?.status === 'pending' && Date.parse(text(current.confirmation_sent_at)) > now - 3_600_000) {
        return { data: 'skip', error: null };
      }
      const sentToday = rows.filter((r) => Date.parse(text(r.confirmation_sent_at)) > now - 86_400_000).length;
      if (sentToday >= Number(params.p_daily_cap)) return { data: 'skip', error: null };
      const values = {
        status: 'pending',
        locale: params.p_locale,
        consent_version: params.p_consent_version,
        consent_at: iso(now),
        confirm_token_hash: params.p_confirm_hash,
        confirm_expires_at: iso(now + 48 * 3_600_000),
        unsubscribe_token_hash: params.p_unsubscribe_hash,
        confirmation_sent_at: iso(now),
        confirmed_at: null,
        unsubscribed_at: null,
        updated_at: iso(now),
      };
      if (current) Object.assign(current, values);
      else rows.push({ id: randomUUID(), email, created_at: iso(now), ...values });
      return { data: 'send', error: null };
    }
    if (fn === 'newsletter_confirm') {
      const row = rows.find(
        (r) => r.confirm_token_hash === params.p_confirm_hash && r.status === 'pending' && Date.parse(text(r.confirm_expires_at)) > now,
      );
      if (!row) return { data: 'invalid', error: null };
      Object.assign(row, { status: 'confirmed', confirmed_at: iso(now), confirm_token_hash: null, confirm_expires_at: null });
      return { data: 'ok', error: null };
    }
    if (fn === 'newsletter_unsubscribe') {
      const row = rows.find((r) => r.unsubscribe_token_hash === params.p_unsubscribe_hash);
      if (!row) return { data: 'invalid', error: null };
      if (row.status !== 'unsubscribed') {
        Object.assign(row, { status: 'unsubscribed', unsubscribed_at: iso(now), confirm_token_hash: null, confirm_expires_at: null });
      }
      return { data: 'ok', error: null };
    }
    throw new Error(`Fonction inconnue : private.${fn}`);
  }

  /** private.admin_users, admin_content_counts, translation_gaps (0009). */
  private adminRpc(query: RecordedQuery): FakeResult {
    const params = (query.payload ?? {}) as Record<string, unknown>;
    if (query.table === 'admin_users') {
      const limit = Number(params.p_limit ?? 20);
      const offset = Number(params.p_offset ?? 0);
      if (limit < 1 || limit > 50 || offset < 0) return { data: null, error: { code: '22023', message: 'limite invalide' } };
      const q = typeof params.p_q === 'string' ? params.p_q.trim() : '';
      const pattern = q ? likeToRegExp(`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`) : null;
      const rows = this.rows('admin_profiles')
        .map((p) => {
          const user = this.rows('auth_users').find((u) => u.id === p.user_id);
          return { profile: p, user };
        })
        .filter(({ profile, user }) => user && (!params.p_id || profile.id === params.p_id))
        .filter(
          ({ profile, user }) =>
            !pattern || pattern.test(text(user!.email)) || pattern.test(text(profile.display_name)),
        )
        .sort((a, b) =>
          text(a.profile.created_at).localeCompare(text(b.profile.created_at)) ||
          text(a.profile.id).localeCompare(text(b.profile.id)),
        );
      return {
        data: rows.slice(offset, offset + limit).map(({ profile, user }) => ({
          id: profile.id,
          user_id: profile.user_id,
          email: user!.email ?? null,
          display_name: profile.display_name ?? null,
          role: profile.role,
          is_active: profile.is_active,
          mfa_enabled: this.rows('mfa_factors').some((f) => f.user_id === profile.user_id && f.status === 'verified'),
          last_sign_in_at: user!.last_sign_in_at ?? null,
          created_at: profile.created_at ?? null,
          updated_at: profile.updated_at ?? null,
          total: rows.length,
        })),
        error: null,
      };
    }
    if (query.table === 'admin_content_counts') {
      const out: Row[] = [];
      const count = (resource: string, table: string) => {
        const totals = new Map<string, number>();
        for (const row of this.rows(table)) totals.set(String(row.status), (totals.get(String(row.status)) ?? 0) + 1);
        for (const [status, total] of totals) out.push({ resource, status, total });
      };
      for (const [resource, table] of ADMIN_RESOURCES) count(resource, table);
      count('contact_messages', 'contact_messages');
      return { data: out, error: null };
    }
    if (query.table === 'translation_gaps') {
      const out: Row[] = [];
      for (const [resource, table, translations, refColumn] of ADMIN_RESOURCES) {
        if (params.p_resource && params.p_resource !== resource) continue;
        const fk = RELATIONS[translations];
        for (const row of this.rows(table)) {
          if (row.status === 'archived') continue;
          const have = this.rows(translations).filter((t) => t[fk] === row.id).map((t) => t.locale);
          const missing = ALL_LOCALES.filter((l) => !have.includes(l));
          if (missing.length) out.push({ resource, id: row.id, ref: refColumn ? row[refColumn] ?? null : null, status: row.status, missing });
        }
      }
      return { data: out, error: null };
    }
    if (query.table.startsWith('newsletter_')) return this.newsletterRpc(query.table, params);
    throw new Error(`Fonction inconnue : private.${query.table}`);
  }

  private match(query: RecordedQuery): Row[] {
    return this.rows(query.table).filter((row) =>
      (query.inFilters ?? []).every(([column, values]) => values.includes(row[column])) &&
      query.filters.every(([op, column, value]) => {
        const actual = row[column];
        if (op === 'eq') return actual === value;
        if (op === 'lte') return actual !== null && actual !== undefined && String(actual as string) <= String(value as string);
        if (op === 'neq') return actual !== value;
        if (op === 'gte') return actual !== null && actual !== undefined && String(actual as string) >= String(value as string);
        if (op === 'ilike') return typeof actual === 'string' && likeToRegExp(String(value)).test(actual);
        if (op === 'not.is') return actual !== null && actual !== undefined;
        if (op === 'is') return value === null ? actual === null || actual === undefined : actual === value;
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
