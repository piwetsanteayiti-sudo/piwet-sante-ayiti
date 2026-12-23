#!/usr/bin/env node
/**
 * Mode démo local — npm run dev:demo
 *
 * Pour voir le site avec ses contenus sans projet Supabase, sans backend
 * NestJS et sans fichier .env :
 *   1. PGlite (PostgreSQL en mémoire) applique les migrations de
 *      supabase/migrations/ : les contenus affichés sont ceux des migrations ;
 *   2. une petite API locale sert les routes publiques GET /api/v1/... (dont
 *      GET /search, recherche globale M6) et
 *      POST /api/v1/contact (message gardé en mémoire), avec les mêmes formes de réponse et les mêmes règles
 *      que le backend : contenus publiés seulement (status = 'published' et
 *      published_at <= now()), colonnes explicites, repli sur le français
 *      signalé (locale, fallback), 404 pour un contenu absent ou non publié ;
 *   3. le serveur de développement est lancé avec VITE_API_URL pointant vers
 *      cette API (variable passée au processus, aucun fichier écrit).
 *
 * Réservé au développement : l'API écoute sur 127.0.0.1 uniquement, ne sert
 * aucune route d'administration ; sa seule écriture est POST /contact (mêmes
 * validations et même limite de débit que l'API), et la base disparaît à
 * l'arrêt.
 * Elle ne remplace pas le backend : en production, le site appelle l'API
 * NestJS (CLAUDE.md, règle 3).
 *
 *   npm run dev:demo                    API + site (http://localhost:5173)
 *   npm run dev:demo -- --api-only      API seule
 *   DEMO_API_PORT=4000 npm run dev:demo port de l'API (3999 par défaut)
 *   DEMO_SEED_FILE=/chemin/essai.sql npm run dev:demo
 *                                       fichier SQL local exécuté après les
 *                                       migrations (jeu d'essai du
 *                                       développeur, jamais commité : le dépôt
 *                                       ne contient aucune actualité fictive)
 *   npm run dev:demo -- --port 5180     options transmises à react-router dev
 *   DEMO_NEWSLETTER=0 npm run dev:demo  infolettre désactivée (activée par défaut)
 *
 * Infolettre (M8) : simulée et activée par défaut. Les inscriptions passent
 * par les vraies fonctions SQL de 0013 (PGlite) ; AUCUN e-mail n'est envoyé :
 * les liens de confirmation et de désabonnement sont affichés dans ce
 * terminal, à la place de l'e-mail. Réservé au poste de développement (base
 * en mémoire, données d'essai) : l'API réelle n'écrit jamais de jeton dans
 * un journal.
 */
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'

const here = dirname(fileURLToPath(import.meta.url))
const frontendDir = join(here, '..')
const migrationsDir = join(frontendDir, '..', 'supabase', 'migrations')

const LOCALES = ['ht', 'fr', 'es', 'en']
const DEFAULT_LOCALE = 'ht'
const FALLBACK_LOCALE = 'fr'
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const HOST = '127.0.0.1'
const NEWSLETTER_ENABLED = process.env.DEMO_NEWSLETTER !== '0'
const PORT = Number(process.env.DEMO_API_PORT ?? 3999)
const NOT_FOUND = 'Ressource introuvable'

// -----------------------------------------------------------------------------
// Base de données en mémoire
// -----------------------------------------------------------------------------

async function createDatabase() {
  const db = new PGlite({ extensions: { pgcrypto, unaccent } })
  await db.exec(readFileSync(join(here, 'demo', 'supabase-stub.sql'), 'utf8'))
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    try {
      await db.exec(readFileSync(join(migrationsDir, file), 'utf8'))
    } catch (error) {
      throw new Error(`Migration ${file} : ${error.message}`, { cause: error })
    }
  }
  // Jeu d'essai local facultatif (DEMO_SEED_FILE) : lu sur le disque du
  // développeur, exécuté dans la base en mémoire seulement.
  const seedFile = process.env.DEMO_SEED_FILE
  if (seedFile) {
    try {
      await db.exec(readFileSync(seedFile, 'utf8'))
    } catch (error) {
      throw new Error(`DEMO_SEED_FILE : ${error.message}`, { cause: error })
    }
    console.log('[démo] jeu d\'essai local chargé (DEMO_SEED_FILE)')
  }
  return { db, files }
}

/** Traductions d'une ligne, en JSON : `translations(<table>, <clé>, <colonnes>)`. */
const translations = (table, foreignKey, parent, columns) =>
  `coalesce((select json_agg(json_build_object(${columns
    .map((c) => `'${c}', t.${c}`)
    .join(', ')})) from public.${table} t where t.${foreignKey} = ${parent}.id), '[]'::json)`

const PUBLISHED = (alias) => `${alias}.status = 'published' and ${alias}.published_at <= now()`

// -----------------------------------------------------------------------------
// Règles du backend (backend/src/common/editorial.ts, locale.ts)
// -----------------------------------------------------------------------------

function pickTranslation(rows, requested) {
  for (const locale of [...new Set([requested, FALLBACK_LOCALE])]) {
    const found = rows?.find((t) => t.locale === locale)
    if (found) return { ...found, locale, fallback: locale !== requested }
  }
  return null
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const notFound = () => new HttpError(404, NOT_FOUND)

function buildTree(rows, toNode) {
  const nodes = new Map()
  for (const row of rows) {
    const node = toNode(row)
    if (node) nodes.set(row.id, { node, parentId: row.parent_id })
  }
  const roots = []
  for (const { node, parentId } of nodes.values()) {
    if (parentId === null) roots.push(node)
    else nodes.get(parentId)?.node.children.push(node)
  }
  return roots
}

// -----------------------------------------------------------------------------
// Routes publiques (cahier § 16.1)
// -----------------------------------------------------------------------------

function createHandlers(db) {
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows

  const pageColumns = ['locale', 'title', 'summary', 'body', 'seo_title', 'seo_description']
  const pageSelect = `select p.slug, p.page_type,
      ${translations('page_translations', 'page_id', 'p', pageColumns)} as translations
    from public.pages p where ${PUBLISHED('p')}`

  function toPage(row, locale) {
    const t = pickTranslation(row.translations, locale)
    if (!t) return null
    return {
      slug: row.slug,
      type: row.page_type,
      title: t.title,
      summary: t.summary,
      body: t.body,
      seoTitle: t.seo_title,
      seoDescription: t.seo_description,
      locale: t.locale,
      fallback: t.fallback,
    }
  }

  async function page(slug, locale) {
    const [row] = await rows(`${pageSelect} and p.slug = $1`, [slug])
    const result = row ? toPage(row, locale) : null
    if (!result) throw notFound()
    return result
  }

  function catalog(table, translationTable, foreignKey, labelColumn, labelField) {
    const select = (fields) => `select c.slug, c.icon,
        ${translations(translationTable, foreignKey, 'c', ['locale', labelColumn, ...fields])} as translations
      from public.${table} c where ${PUBLISHED('c')}`
    const toEntry = (row, locale) => {
      const t = pickTranslation(row.translations, locale)
      if (!t) return null
      return {
        slug: row.slug,
        icon: row.icon,
        [labelField]: t[labelColumn],
        shortDescription: t.short_description,
        locale: t.locale,
        fallback: t.fallback,
      }
    }
    return {
      async list(locale) {
        const list = await rows(`${select(['short_description'])} order by c.sort_order`)
        return list.flatMap((row) => toEntry(row, locale) ?? [])
      },
      async get(slug, locale) {
        const fields = ['short_description', 'description', 'seo_title', 'seo_description']
        const [row] = await rows(`${select(fields)} and c.slug = $1`, [slug])
        const entry = row ? toEntry(row, locale) : null
        if (!entry) throw notFound()
        const t = pickTranslation(row.translations, locale)
        return {
          ...entry,
          description: t.description,
          seoTitle: t.seo_title,
          seoDescription: t.seo_description,
        }
      },
    }
  }

  // Publications (M3) : mêmes fonctions SQL que l'API (search_publications,
  // publication_facets, migration 0006). La démo n'a pas de stockage de
  // fichiers : couverture et PDF sont toujours null.
  const publicationColumns = (fields) => `select p.id, p.slug, p.type, p.publication_date::text as publication_date,
      p.authors, p.keywords, p.doi, p.license,
      ${translations('publication_translations', 'publication_id', 'p', ['locale', 'title', 'summary', ...fields])} as translations
    from public.publications p where ${PUBLISHED('p')}`

  function toPublication(row, locale) {
    const t = pickTranslation(row.translations, locale)
    if (!t) return null
    return {
      slug: row.slug,
      type: row.type,
      publicationDate: row.publication_date,
      authors: row.authors,
      title: t.title,
      summary: t.summary,
      cover: null,
      pdf: null,
      locale: t.locale,
      fallback: t.fallback,
    }
  }

  // Actualités (M4) : mêmes filtres que NewsService (publié, date atteinte),
  // de la plus récente à la plus ancienne. Sans stockage de fichiers, la
  // couverture est toujours null.
  const newsColumns = (fields) => `select n.id, n.slug, to_json(n.published_at) #>> '{}' as published_at,
      ${translations('news_translations', 'news_id', 'n', ['locale', 'title', 'summary', ...fields])} as translations
    from public.news n where ${PUBLISHED('n')}`

  function toNews(row, locale) {
    const t = pickTranslation(row.translations, locale)
    if (!t) return null
    return {
      slug: row.slug,
      publishedAt: new Date(row.published_at).toISOString(),
      title: t.title,
      summary: t.summary,
      cover: null,
      locale: t.locale,
      fallback: t.fallback,
    }
  }

  const news = {
    async list({ locale, page, limit }) {
      const [{ total }] = await rows(`select count(*)::int as total from public.news n where ${PUBLISHED('n')}`)
      const list = await rows(`${newsColumns([])} order by n.published_at desc, n.id limit $1 offset $2`, [limit, (page - 1) * limit])
      return {
        data: list.flatMap((row) => toNews(row, locale) ?? []),
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      }
    },
    async get(slug, locale) {
      const [row] = await rows(`${newsColumns(['body', 'seo_title', 'seo_description'])} and n.slug = $1`, [slug])
      const summary = row ? toNews(row, locale) : null
      if (!summary) throw notFound()
      const t = pickTranslation(row.translations, locale)
      return { ...summary, body: t.body, seoTitle: t.seo_title, seoDescription: t.seo_description }
    },
  }

  const publications = {
    async list({ locale, category, year, q, page, limit }) {
      const search = (offset, size) =>
        rows('select id, total_count from public.search_publications($1, $2, $3, $4, $5)', [q, category, year, size, offset])
      let found = await search((page - 1) * limit, limit)
      let total = Number(found[0]?.total_count ?? 0)
      if (found.length === 0 && page > 1) total = Number((await search(0, 1))[0]?.total_count ?? 0)
      const ids = found.map((r) => r.id)
      const details = ids.length ? await rows(`${publicationColumns([])} and p.id = any($1::uuid[])`, [ids]) : []
      const byId = new Map(details.map((r) => [r.id, r]))
      const facetRows = await rows('select facet, value, total from public.publication_facets()')
      const count = (facet, value) => Number(facetRows.find((f) => f.facet === facet && f.value === value)?.total ?? 0)
      const categories = PUBLICATION_TYPES.map((value) => ({ value, total: count('type', value) }))
      return {
        data: ids.flatMap((id) => (byId.has(id) ? (toPublication(byId.get(id), locale) ?? []) : [])),
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
        facets: {
          categories,
          years: facetRows
            .filter((f) => f.facet === 'year')
            .map((f) => ({ value: Number(f.value), total: Number(f.total) }))
            .sort((a, b) => b.value - a.value),
          total: categories.reduce((sum, c) => sum + c.total, 0),
        },
      }
    },
    async get(slug, locale) {
      const [row] = await rows(`${publicationColumns(['description', 'seo_title', 'seo_description'])} and p.slug = $1`, [slug])
      const summary = row ? toPublication(row, locale) : null
      if (!summary) throw notFound()
      const t = pickTranslation(row.translations, locale)
      return {
        ...summary,
        description: t.description,
        keywords: row.keywords,
        doi: row.doi,
        license: row.license,
        seoTitle: t.seo_title,
        seoDescription: t.seo_description,
      }
    },
  }

  const expertise = catalog('expertise_domains', 'expertise_translations', 'domain_id', 'name', 'name')
  const services = catalog('services', 'service_translations', 'service_id', 'title', 'title')

  // Partenariats (M5) : types et axes publiés, description courte en texte brut.
  async function partnershipList(table, translationTable, foreignKey, labelColumn, locale) {
    const list = await rows(`select c.slug, c.icon,
        ${translations(translationTable, foreignKey, 'c', ['locale', labelColumn, 'description'])} as translations
      from public.${table} c where ${PUBLISHED('c')} order by c.sort_order`)
    return list.flatMap((row) => {
      const t = pickTranslation(row.translations, locale)
      if (!t) return []
      return [{ slug: row.slug, icon: row.icon, [labelColumn]: t[labelColumn], description: t.description, locale: t.locale, fallback: t.fallback }]
    })
  }

  /**
   * GET /search (M6) : public.search_site (0010) avec les mêmes paramètres que
   * le backend ; lignes inattendues écartées, extrait décodé et coupé à 200
   * caractères comme SearchService.
   */
  async function search({ q, locale, type, page, limit }) {
    const [{ r }] = await rows('select public.search_site($1, $2, $3, $4, $5) as r', [q, locale, type, limit, (page - 1) * limit])
    const results = (Array.isArray(r?.results) ? r.results : []).flatMap((row) => {
      if (!SEARCH_TYPES.includes(row.type) || !SLUG_PATTERN.test(row.slug ?? '') || typeof row.title !== 'string') return []
      if (row.type === 'page' && !SEARCH_PAGE_TYPES.includes(row.pageType)) return []
      return [{
        type: row.type,
        slug: row.slug,
        ...(row.type === 'page' && { pageType: row.pageType }),
        title: row.title.trim(),
        excerpt: searchExcerpt(row.excerpt),
        locale: row.locale,
        fallback: row.locale !== locale,
      }]
    })
    const total = Number(r?.total ?? 0)
    const counts = Object.fromEntries(SEARCH_TYPES.map((t) => [t, Number(r?.counts?.[t] ?? 0)]))
    return { data: results, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, counts }
  }

  return {
    search,

    async 'site-settings'() {
      const [settings] = await rows(
        'select site_name, default_locale, email, phones from public.site_settings where singleton = true',
      )
      if (!settings) throw notFound()
      const links = await rows(
        `select network, url from public.social_links
         where visible = true and url is not null order by sort_order`,
      )
      return {
        siteName: settings.site_name,
        defaultLocale: settings.default_locale,
        email: settings.email,
        phones: settings.phones,
        socialLinks: links.filter((l) => l.url.startsWith('https://')),
        newsletterEnabled: NEWSLETTER_ENABLED,
      }
    },

    async navigation(locale) {
      const list = await rows(`select n.id, n.parent_id, n.route,
          ${translations('navigation_translations', 'item_id', 'n', ['locale', 'label'])} as translations
        from public.navigation_items n
        where n.status = 'published' and n.visible = true order by n.sort_order`)
      return buildTree(list, (row) => {
        const t = pickTranslation(row.translations, locale)
        if (!t) return null
        return { route: row.route, label: t.label, locale: t.locale, fallback: t.fallback, children: [] }
      })
    },

    page,

    async about(locale) {
      const intro = await page('a-propos', locale).catch((error) => {
        if (error instanceof HttpError && error.status === 404) return null
        throw error
      })
      const sectionRows = await rows(`${pageSelect} and p.page_type = 'about_section' order by p.sort_order`)
      const valueRows = await rows(`select v.code, v.icon,
          ${translations('value_translations', 'value_id', 'v', ['locale', 'label', 'description'])} as translations
        from public.institution_values v where ${PUBLISHED('v')} order by v.sort_order`)
      const bodyRows = await rows(`select g.id, g.parent_id, g.code,
          ${translations('governance_translations', 'body_id', 'g', ['locale', 'name', 'role', 'description'])} as translations
        from public.governance_bodies g where ${PUBLISHED('g')} order by g.sort_order`)
      return {
        intro,
        sections: sectionRows.flatMap((row) => toPage(row, locale) ?? []),
        values: valueRows.flatMap((row) => {
          const t = pickTranslation(row.translations, locale)
          if (!t) return []
          return [{ code: row.code, icon: row.icon, label: t.label, description: t.description, locale: t.locale, fallback: t.fallback }]
        }),
        governance: buildTree(bodyRows, (row) => {
          const t = pickTranslation(row.translations, locale)
          if (!t) return null
          return { code: row.code, name: t.name, role: t.role, description: t.description, locale: t.locale, fallback: t.fallback, children: [] }
        }),
      }
    },

    async founder(locale) {
      const [row] = await rows(`select f.full_name, f.profile_url,
          ${translations('founder_translations', 'founder_id', 'f', ['locale', 'role', 'education', 'short_bio', 'biography'])} as translations
        from public.founder_profile f where f.singleton = true and ${PUBLISHED('f')}`)
      const t = row ? pickTranslation(row.translations, locale) : null
      if (!row || !t) throw notFound()
      return {
        fullName: row.full_name,
        portrait: null,
        profileUrl: row.profile_url,
        role: t.role,
        education: t.education,
        shortBio: t.short_bio,
        biography: t.biography,
        locale: t.locale,
        fallback: t.fallback,
      }
    },

    expertise,
    services,
    publications,
    news,

    async partnerships(locale) {
      return {
        types: await partnershipList('partnership_types', 'partnership_translations', 'type_id', 'name', locale),
        axes: await partnershipList('partnership_axes', 'partnership_axis_translations', 'axis_id', 'title', locale),
      }
    },

    /**
     * POST /newsletter/subscriptions (M8) : décision par private.newsletter_subscribe
     * (0013) ; si un e-mail doit partir, les liens sont affichés dans le terminal.
     */
    async newsletterSubscribe({ email, locale, website }, origin) {
      if (website) return { status: 'pending' }
      const tokens = { confirm: randomBytes(32).toString('base64url'), unsubscribe: randomBytes(32).toString('base64url') }
      const [{ decision }] = await rows('select private.newsletter_subscribe($1, $2, $3, $4, $5, $6) as decision', [
        email, locale, 'v1', sha256(tokens.confirm), sha256(tokens.unsubscribe), 200,
      ])
      if (decision === 'send') {
        console.log(`[démo] infolettre : e-mail de confirmation NON envoyé à ${maskEmail(email)} (simulation). Liens :`)
        console.log(`        confirmer     ${origin}/${locale}/infolettre/confirmation#jeton=${tokens.confirm}`)
        console.log(`        se désabonner ${origin}/${locale}/infolettre/desabonnement#jeton=${tokens.unsubscribe}`)
      } else {
        console.log(`[démo] infolettre : aucun e-mail pour ${maskEmail(email)} (déjà confirmée, envoi récent ou plafond)`)
      }
      return { status: 'pending' }
    },

    /** POST /newsletter/confirmations et /unsubscriptions (M8). */
    async newsletterToken(kind, token) {
      const fn = kind === 'confirm' ? 'newsletter_confirm' : 'newsletter_unsubscribe'
      const [{ result }] = await rows(`select private.${fn}($1) as result`, [sha256(token)])
      if (result !== 'ok') throw new HttpError(400, 'Lien invalide ou expiré')
      console.log(`[démo] infolettre : ${kind === 'confirm' ? 'inscription confirmée' : 'désabonnement enregistré'}`)
      return { status: kind === 'confirm' ? 'confirmed' : 'unsubscribed' }
    },

    /** POST /contact : message enregistré dans PGlite (en mémoire, perdu à l'arrêt de la démo). */
    async contact(message) {
      if (message.website) return { reference: `C-${randomBytes(4).toString('hex').toUpperCase()}` }
      const [row] = await rows(
        `insert into private.contact_messages (full_name, email, organization, subject, message, locale)
         values ($1, $2, $3, $4, $5, $6) returning reference`,
        [message.fullName, message.email, message.organization, message.subject, message.message, message.locale],
      )
      console.log(`[démo] message de contact enregistré (${row.reference})`)
      return { reference: row.reference }
    },
  }
}

// -----------------------------------------------------------------------------
// POST /contact : mêmes règles que CreateContactMessageDto (backend)
// -----------------------------------------------------------------------------

const CONTACT_SUBJECTS = ['general', 'partnership', 'technical-assistance', 'other']
const CONTACT_FIELDS = new Set(['fullName', 'email', 'organization', 'subject', 'message', 'locale', 'website'])
const MAX_BODY_BYTES = 16 * 1024
// oxlint-disable-next-line no-control-regex
const SINGLE_LINE = /^[^\u0000-\u001f\u007f]*$/
// oxlint-disable-next-line no-control-regex
const MULTI_LINE = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/

function validateContact(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Corps invalide')
  for (const key of Object.keys(body)) {
    if (!CONTACT_FIELDS.has(key)) throw new HttpError(400, `property ${key} should not exist`)
  }
  const text = (key, min, max, pattern) => {
    const value = typeof body[key] === 'string' ? body[key].trim() : null
    if (value === null || value.length < min || value.length > max || !pattern.test(value)) {
      throw new HttpError(400, `${key} invalide`)
    }
    return value
  }
  const email = text('email', 3, 254, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/)
  const subject = body.subject ?? 'general'
  if (!CONTACT_SUBJECTS.includes(subject)) throw new HttpError(400, 'subject invalide')
  if (!LOCALES.includes(body.locale)) throw new HttpError(400, 'locale invalide')
  if (body.website !== undefined && (typeof body.website !== 'string' || body.website.length > 200)) {
    throw new HttpError(400, 'website invalide')
  }
  return {
    fullName: text('fullName', 2, 150, SINGLE_LINE),
    email,
    organization: text('organization', 2, 200, SINGLE_LINE),
    subject,
    message: text('message', 20, 3000, MULTI_LINE),
    locale: body.locale,
    website: body.website,
  }
}

// -----------------------------------------------------------------------------
// Infolettre (M8) : mêmes règles que SubscribeDto et NewsletterTokenDto
// -----------------------------------------------------------------------------

const NEWSLETTER_FIELDS = new Set(['email', 'locale', 'consent', 'website'])
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

const sha256 = (value) => createHash('sha256').update(value, 'utf8').digest('hex')

/** Adresse masquée, comme maskEmail (backend). */
function maskEmail(value) {
  const at = value.lastIndexOf('@')
  const dot = value.lastIndexOf('.')
  return at > 0 && dot > at + 1 ? `${value[0]}***@${value[at + 1]}***${value.slice(dot)}` : '***'
}

function validateSubscription(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Corps invalide')
  for (const key of Object.keys(body)) {
    if (!NEWSLETTER_FIELDS.has(key)) throw new HttpError(400, `property ${key} should not exist`)
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) throw new HttpError(400, 'email invalide')
  if (!LOCALES.includes(body.locale)) throw new HttpError(400, 'locale invalide')
  if (body.consent !== true) throw new HttpError(400, 'consent must be equal to true')
  if (body.website !== undefined && (typeof body.website !== 'string' || body.website.length > 200)) {
    throw new HttpError(400, 'website invalide')
  }
  return { email, locale: body.locale, website: body.website }
}

function validateToken(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Corps invalide')
  for (const key of Object.keys(body)) {
    if (key !== 'token') throw new HttpError(400, `property ${key} should not exist`)
  }
  if (typeof body.token !== 'string' || !TOKEN_PATTERN.test(body.token)) throw new HttpError(400, 'token invalide')
  return body.token
}

/** Limites de débit de l'infolettre, comme l'API : 5 inscriptions et 10 liens par minute (ici pour tout le poste). */
const subscribeHits = []
const tokenHits = []
function checkRate(hits, limit) {
  const now = Date.now()
  while (hits.length && now - hits[0] > 60_000) hits.shift()
  if (hits.length >= limit) throw new HttpError(429, 'ThrottlerException: Too Many Requests')
  hits.push(now)
}

/** Limite de débit de POST /contact, comme l'API : 5 envois par minute (ici pour tout le poste). */
const contactHits = []
function checkContactRate() {
  const now = Date.now()
  while (contactHits.length && now - contactHits[0] > 60_000) contactHits.shift()
  if (contactHits.length >= 5) throw new HttpError(429, 'ThrottlerException: Too Many Requests')
  contactHits.push(now)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) {
      reject(new HttpError(415, 'JSON attendu'))
      return
    }
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Corps trop volumineux'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new HttpError(400, 'JSON invalide'))
      }
    })
    req.on('error', reject)
  })
}

// -----------------------------------------------------------------------------
// Serveur HTTP (lecture seule, 127.0.0.1)
// -----------------------------------------------------------------------------

const CATALOG_PARAMS = ['category', 'year', 'q', 'page', 'limit']
const NEWS_PARAMS = ['page', 'limit']
const SEARCH_PARAMS = ['q', 'type', 'page', 'limit']
const SEARCH_TYPES = ['page', 'expertise', 'service', 'publication', 'news']
const SEARCH_PAGE_TYPES = ['home', 'about', 'about_section']
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Extrait de résultat : même mise en forme que toExcerpt (backend). */
function searchExcerpt(value) {
  if (typeof value !== 'string') return ''
  const text = value
    .replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]+);/gi, (entity, code) => {
      const lower = code.toLowerCase()
      if (lower.startsWith('#')) {
        const point = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10)
        return point > 0x1f && point <= 0x10ffff && !(point >= 0x7f && point <= 0x9f) ? String.fromCodePoint(point) : ' '
      }
      return ENTITIES[lower] ?? entity
    })
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= 200) return text
  const cut = text.slice(0, 199)
  const space = cut.lastIndexOf(' ')
  return `${(space > 120 ? cut.slice(0, space) : cut).trimEnd()}…`
}
const PUBLICATION_TYPES = ['scientific-article', 'technical-report', 'study', 'policy-brief', 'guide-tool']

/**
 * Paramètres de requête : `locale` partout, filtres du catalogue sur
 * GET /publications, pagination sur GET /news.
 */
function parseQuery(url) {
  const path = url.pathname.replace(/^\/api\/v1/, '')
  const extra =
    path === '/publications' ? CATALOG_PARAMS : path === '/news' ? NEWS_PARAMS : path === '/search' ? SEARCH_PARAMS : []
  const allowed = new Set(['locale', ...extra])
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) throw new HttpError(400, `property ${key} should not exist`)
    if (url.searchParams.getAll(key).length > 1) throw new HttpError(400, `${key} en double`)
  }
  const locale = url.searchParams.get('locale') ?? DEFAULT_LOCALE
  if (!LOCALES.includes(locale)) {
    throw new HttpError(400, `locale must be one of the following values: ${LOCALES.join(', ')}`)
  }
  return locale
}

/** Mêmes règles que PublicationsQueryDto (backend). */
function parseCatalogQuery(url, locale) {
  const get = (key) => url.searchParams.get(key)
  const integer = (key, min, max, fallback) => {
    const raw = get(key)
    if (raw === null) return fallback
    const value = Number(raw)
    if (!/^\d+$/.test(raw) || value < min || value > max) throw new HttpError(400, `${key} invalide`)
    return value
  }
  const category = get('category')
  if (category !== null && !PUBLICATION_TYPES.includes(category)) throw new HttpError(400, 'category invalide')
  const q = get('q')?.trim() ?? ''
  if (q.length > 100) throw new HttpError(400, 'q trop long')
  return {
    locale,
    category,
    year: integer('year', 1900, 2100, null),
    q: q || null,
    page: integer('page', 1, 1000, 1),
    limit: integer('limit', 1, 50, 6),
  }
}

/** Mêmes règles que NewsQueryDto (backend) : page ≤ 1000, limit ≤ 50 (9 par défaut). */
function parseNewsQuery(url, locale) {
  const integer = (key, min, max, fallback) => {
    const raw = url.searchParams.get(key)
    if (raw === null) return fallback
    const value = Number(raw)
    if (!/^\d+$/.test(raw) || value < min || value > max) throw new HttpError(400, `${key} invalide`)
    return value
  }
  return { locale, page: integer('page', 1, 1000, 1), limit: integer('limit', 1, 50, 9) }
}

/** Mêmes règles que SearchQueryDto (backend) : q de 2 à 100 caractères, limit ≤ 20 (10 par défaut). */
function parseSearchQuery(url, locale) {
  const integer = (key, min, max, fallback) => {
    const raw = url.searchParams.get(key)
    if (raw === null) return fallback
    const value = Number(raw)
    if (!/^\d+$/.test(raw) || value < min || value > max) throw new HttpError(400, `${key} invalide`)
    return value
  }
  const q = (url.searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim()
  // eslint-disable-next-line no-control-regex
  if (q.length < 2 || q.length > 100 || /[\u0000-\u001f\u007f-\u009f]/.test(q)) throw new HttpError(400, 'q invalide')
  const type = url.searchParams.get('type')
  if (type !== null && !SEARCH_TYPES.includes(type)) throw new HttpError(400, 'type invalide')
  return { q, locale, type, page: integer('page', 1, 1000, 1), limit: integer('limit', 1, 20, 10) }
}

/** Limite de débit de GET /search, comme l'API : 30 recherches par minute (ici pour tout le poste). */
const searchHits = []
function checkSearchRate() {
  const now = Date.now()
  while (searchHits.length && now - searchHits[0] > 60_000) searchHits.shift()
  if (searchHits.length >= 30) throw new HttpError(429, 'ThrottlerException: Too Many Requests')
  searchHits.push(now)
}

function checkSlug(slug) {
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) throw new HttpError(400, 'slug invalide')
  return slug
}

async function route(handlers, url, locale) {
  const pathname = url.pathname
  const path = pathname.replace(/^\/api\/v1/, '')
  let match
  if (path === '/health') return { status: 'ok' }
  if (path === '/site-settings') return handlers['site-settings']()
  if (path === '/navigation') return handlers.navigation(locale)
  if ((match = path.match(/^\/pages\/([^/]+)$/))) return handlers.page(checkSlug(match[1]), locale)
  if (path === '/about') return handlers.about(locale)
  if (path === '/founder') return handlers.founder(locale)
  if (path === '/partnerships') return handlers.partnerships(locale)
  if (path === '/publications') return handlers.publications.list(parseCatalogQuery(url, locale))
  if ((match = path.match(/^\/publications\/([^/]+)$/))) return handlers.publications.get(checkSlug(match[1]), locale)
  if (path === '/news') return handlers.news.list(parseNewsQuery(url, locale))
  if ((match = path.match(/^\/news\/([^/]+)$/))) return handlers.news.get(checkSlug(match[1]), locale)
  if (path === '/search') {
    const query = parseSearchQuery(url, locale)
    checkSearchRate()
    return handlers.search(query)
  }
  for (const name of ['expertise', 'services']) {
    if (path === `/${name}`) return handlers[name].list(locale)
    if ((match = path.match(new RegExp(`^/${name}/([^/]+)$`)))) {
      return handlers[name].get(checkSlug(match[1]), locale)
    }
  }
  throw notFound()
}

function startApi(handlers) {
  const server = createServer(async (req, res) => {
    // Site local seulement (localhost ou 127.0.0.1, tout port de développement).
    const origin = req.headers.origin
    if (origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')

    const send = (status, body) => {
      res.statusCode = status
      res.end(JSON.stringify(body))
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST')
      res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type')
      res.statusCode = 204
      return res.end()
    }

    const url = new URL(req.url, `http://${HOST}`)
    // Seule écriture de la démo : le formulaire de contact (M5).
    if (req.method === 'POST' && url.pathname === '/api/v1/contact' && url.search === '') {
      try {
        checkContactRate()
        const message = validateContact(await readJson(req))
        return send(201, await handlers.contact(message))
      } catch (error) {
        if (error instanceof HttpError) return send(error.status, { statusCode: error.status, message: error.message })
        console.error('[démo] erreur interne (contact)')
        return send(500, { statusCode: 500, message: 'Une erreur interne est survenue. Merci de réessayer plus tard.' })
      }
    }
    // Infolettre simulée (M8) : 404 si DEMO_NEWSLETTER=0, comme l'API désactivée.
    const newsletterRoute = {
      '/api/v1/newsletter/subscriptions': 'subscribe',
      '/api/v1/newsletter/confirmations': 'confirm',
      '/api/v1/newsletter/unsubscriptions': 'unsubscribe',
    }[url.pathname]
    if (req.method === 'POST' && newsletterRoute && url.search === '') {
      try {
        if (!NEWSLETTER_ENABLED) throw notFound()
        if (newsletterRoute === 'subscribe') {
          checkRate(subscribeHits, 5)
          const body = validateSubscription(await readJson(req))
          // Liens vers le site qui a fait la demande (poste local seulement).
          const siteOrigin = origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : 'http://localhost:5173'
          return send(202, await handlers.newsletterSubscribe(body, siteOrigin))
        }
        checkRate(tokenHits, 10)
        return send(200, await handlers.newsletterToken(newsletterRoute, validateToken(await readJson(req))))
      } catch (error) {
        if (error instanceof HttpError) return send(error.status, { statusCode: error.status, message: error.message })
        console.error('[démo] erreur interne (infolettre)')
        return send(500, { statusCode: 500, message: 'Une erreur interne est survenue. Merci de réessayer plus tard.' })
      }
    }
    if (req.method !== 'GET') return send(405, { statusCode: 405, message: 'Méthode non autorisée (démo : GET, POST /contact et /newsletter/* seulement)' })

    try {
      const locale = parseQuery(url)
      send(200, await route(handlers, url, locale))
    } catch (error) {
      if (error instanceof HttpError) {
        return send(error.status, { statusCode: error.status, message: error.message })
      }
      console.error('[démo] erreur interne :', error.message)
      send(500, { statusCode: 500, message: 'Une erreur interne est survenue. Merci de réessayer plus tard.' })
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(PORT, HOST, () => resolve(server))
  })
}

// -----------------------------------------------------------------------------
// Lancement
// -----------------------------------------------------------------------------

const args = process.argv.slice(2)
const apiOnly = args.includes('--api-only')
const devArgs = args.filter((a) => a !== '--api-only')

const started = Date.now()
const { db, files } = await createDatabase()
let server
try {
  server = await startApi(createHandlers(db))
} catch (error) {
  console.error(`[démo] impossible d'écouter sur ${HOST}:${PORT} (${error.code ?? error.message}).`)
  console.error('[démo] port déjà pris ? Choisir un autre port : DEMO_API_PORT=4000 npm run dev:demo')
  process.exit(1)
}
const apiUrl = `http://localhost:${PORT}/api/v1`
console.log(`[démo] ${files.length} migrations appliquées dans PGlite (${Date.now() - started} ms)`)
console.log(`[démo] API locale (lecture, et POST /contact en mémoire) : ${apiUrl}`)
console.log(NEWSLETTER_ENABLED
  ? '[démo] infolettre simulée : aucun e-mail envoyé, liens affichés dans ce terminal (DEMO_NEWSLETTER=0 pour la désactiver)'
  : '[démo] infolettre désactivée (DEMO_NEWSLETTER=0)')

const stop = async (code = 0) => {
  server.close()
  await db.close().catch(() => {})
  process.exit(code)
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

if (!apiOnly) {
  const require = createRequire(import.meta.url)
  const bin = join(dirname(require.resolve('@react-router/dev/package.json')), 'bin.cjs')
  const child = spawn(process.execPath, [bin, 'dev', ...devArgs], {
    cwd: frontendDir,
    stdio: 'inherit',
    env: { ...process.env, VITE_API_URL: apiUrl },
  })
  child.on('exit', (code) => stop(code ?? 0))
}
