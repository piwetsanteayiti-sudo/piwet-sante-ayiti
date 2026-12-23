/**
 * Contenus éditoriaux de l'administration (M7, PR C1) : un descripteur par
 * ressource de l'API /admin/*. Les champs, limites et motifs reprennent les
 * DTO du backend (contrôle de confort : l'API revalide tout) ; les rôles par
 * action reprennent matrice-permissions.md (affichage seulement : l'API
 * refuse en 403 ce que le rôle ne permet pas).
 *
 * Ce fichier est aussi lu par routes.js au build (Node) : aucun import du
 * navigateur ici.
 */

export const CONTENT_LOCALES = ['ht', 'fr', 'es', 'en']
/** Langue de référence : requise pour publier, non modifiable par le Traducteur. */
export const REFERENCE_LOCALE = 'fr'
export const CONTENT_STATUSES = ['draft', 'review', 'published', 'archived']

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const ROUTE_PATTERN = /^\/[a-z0-9/-]*$/
export const DOI_PATTERN = /^10\.[0-9]{4,9}\/\S+$/
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const ALL = ['translator', 'editor', 'admin']
const EA = ['editor', 'admin']
const A = ['admin']

const SORT_ORDER = { name: 'sortOrder', type: 'int', min: 0, max: 10000 }
const SEO = [
  { name: 'seoTitle', type: 'text', max: 70 },
  { name: 'seoDescription', type: 'textarea', max: 160 },
]

const EXPERTISE_ICONS = [
  'public-health',
  'health-policy',
  'health-economics',
  'quality-management',
  'medical-audit',
  'health-services',
  'health-communication',
  'digital-health',
  'scientific-research',
]
const SERVICE_ICONS = [
  'consulting',
  'research-studies',
  'training',
  'technical-assistance',
  'program-evaluation',
  'strategic-planning',
  'quality-audit',
  'health-innovation',
]
const VALUE_ICONS = ['equity', 'community', 'transparency', 'ethics', 'innovation', 'quality', 'rights']
const PARTNERSHIP_TYPE_ICONS = [
  'public-institutions',
  'international-organizations',
  'universities',
  'hospitals',
  'community-organizations',
  'private-sector',
]
const PARTNERSHIP_AXIS_ICONS = ['research', 'technical-assistance', 'capacity-building', 'program-implementation']
export const PAGE_TYPES = ['home', 'about', 'about_section', 'standard']
export const PUBLICATION_TYPES = ['scientific-article', 'technical-report', 'study', 'policy-brief', 'guide-tool']

/**
 * Champ : name (clé de l'API), type (slug | text | textarea | rich | int |
 * select | bool | date | route | doi | https | list | parent), required,
 * min/max (longueur ou valeur), options (select), createOnly (non modifiable
 * après création), lines (list : une valeur par ligne, sinon virgules).
 */
export const CONTENT_RESOURCES = [
  {
    key: 'pages',
    group: 'pages',
    path: 'pages',
    api: '/admin/pages',
    mode: 'paged',
    idField: 'slug',
    labelField: 'title',
    sortable: ['updated_at', 'created_at', 'published_at', 'sort_order', 'slug'],
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'pageType', type: 'select', required: true, options: PAGE_TYPES, optionPrefix: 'pageTypes' },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'title', type: 'text', required: true, max: 200 },
      { name: 'summary', type: 'textarea', max: 1000 },
      { name: 'body', type: 'rich', max: 50000 },
      ...SEO,
    ],
    roles: { create: EA, edit: EA, status: EA, publish: EA, archive: EA },
  },
  {
    key: 'values',
    group: 'institution',
    path: 'a-propos/valeurs',
    api: '/admin/about/values',
    listApi: '/admin/about',
    overviewKey: 'values',
    mode: 'overview',
    idField: 'code',
    labelField: 'label',
    sortable: ['sort_order', 'updated_at'],
    fields: [
      { name: 'code', type: 'slug', required: true, max: 60, createOnly: true },
      { name: 'icon', type: 'select', required: true, options: VALUE_ICONS },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'label', type: 'text', required: true, max: 80 },
      { name: 'description', type: 'textarea', max: 500 },
    ],
    roles: { create: A, edit: EA, status: EA, publish: EA, archive: A },
  },
  {
    key: 'governance',
    group: 'institution',
    path: 'a-propos/gouvernance',
    api: '/admin/about/governance',
    listApi: '/admin/about',
    overviewKey: 'governance',
    mode: 'overview',
    idField: 'code',
    labelField: 'name',
    sortable: ['sort_order', 'updated_at'],
    fields: [
      { name: 'code', type: 'slug', required: true, max: 60, createOnly: true },
      { name: 'parentId', type: 'parent' },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'name', type: 'text', required: true, max: 120 },
      { name: 'role', type: 'text', max: 120 },
      { name: 'description', type: 'textarea', max: 1000 },
    ],
    roles: { create: A, edit: EA, status: EA, publish: EA, archive: A },
  },
  {
    key: 'founder',
    group: 'institution',
    path: 'a-propos/fondateur',
    api: '/admin/founder',
    mode: 'single',
    idField: 'fullName',
    labelField: 'role',
    fields: [
      { name: 'fullName', type: 'text', required: true, max: 120 },
      { name: 'profileUrl', type: 'https', max: 500 },
    ],
    translationFields: [
      { name: 'role', type: 'text', required: true, max: 160 },
      { name: 'education', type: 'list', lines: true, maxItems: 10, itemMax: 300 },
      { name: 'shortBio', type: 'textarea', max: 600 },
      { name: 'biography', type: 'rich', max: 20000 },
    ],
    // Fondateur : profil unique, ni création ni suppression (matrice, note 5).
    roles: { create: [], edit: EA, status: A, publish: A, archive: A },
  },
  {
    key: 'navigation',
    group: 'navigation',
    path: 'navigation',
    api: '/admin/navigation',
    mode: 'paged',
    idField: 'route',
    labelField: 'label',
    sortable: ['sort_order', 'updated_at', 'created_at'],
    noPublishedAt: true,
    fields: [
      { name: 'route', type: 'route', max: 120 },
      { name: 'parentId', type: 'parent' },
      SORT_ORDER,
      { name: 'visible', type: 'bool' },
    ],
    translationFields: [{ name: 'label', type: 'text', required: true, max: 80 }],
    roles: { create: A, edit: A, status: A, publish: A, archive: A },
  },
  {
    key: 'expertise',
    group: 'expertise',
    path: 'expertise/domaines',
    api: '/admin/expertise',
    mode: 'paged',
    idField: 'slug',
    labelField: 'name',
    sortable: ['sort_order', 'updated_at', 'created_at', 'published_at', 'slug'],
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'icon', type: 'select', required: true, options: EXPERTISE_ICONS, optionPrefix: 'expertiseIcons', iconPreview: true },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'name', type: 'text', required: true, max: 120 },
      { name: 'shortDescription', type: 'textarea', max: 400 },
      { name: 'description', type: 'rich', max: 20000 },
      ...SEO,
    ],
    roles: { create: A, edit: EA, status: EA, publish: EA, archive: A },
  },
  {
    key: 'services',
    group: 'expertise',
    path: 'expertise/services',
    api: '/admin/services',
    mode: 'paged',
    idField: 'slug',
    labelField: 'title',
    sortable: ['sort_order', 'updated_at', 'created_at', 'published_at', 'slug'],
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'icon', type: 'select', required: true, options: SERVICE_ICONS, iconPreview: true },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'title', type: 'text', required: true, max: 160 },
      { name: 'shortDescription', type: 'textarea', max: 400 },
      { name: 'description', type: 'rich', max: 20000 },
      ...SEO,
    ],
    roles: { create: A, edit: EA, status: EA, publish: EA, archive: A },
  },
  {
    key: 'publications',
    group: 'publications',
    path: 'publications',
    api: '/admin/publications',
    mode: 'paged',
    idField: 'slug',
    labelField: 'title',
    sortable: ['updated_at', 'created_at', 'published_at', 'publication_date', 'slug'],
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'type', type: 'select', required: true, options: PUBLICATION_TYPES, optionPrefix: 'publicationTypes' },
      { name: 'publicationDate', type: 'date', required: true },
      { name: 'authors', type: 'text', required: true, max: 300 },
      { name: 'keywords', type: 'list', maxItems: 20, itemMax: 60 },
      { name: 'doi', type: 'doi', max: 200 },
      { name: 'license', type: 'text', max: 120 },
      { name: 'coverId', type: 'media', kind: 'image' },
      // Requis par l'API pour publier (409 sinon), pas pour enregistrer.
      { name: 'pdfId', type: 'media', kind: 'pdf' },
    ],
    translationFields: [
      { name: 'title', type: 'text', required: true, max: 250 },
      { name: 'summary', type: 'textarea', max: 600 },
      { name: 'description', type: 'rich', max: 20000 },
      ...SEO,
    ],
    // Publier ou dépublier : Administrateur seul (matrice, note 4).
    roles: { create: EA, edit: EA, status: EA, publish: A, archive: EA },
  },
  {
    key: 'news',
    group: 'news',
    path: 'actualites',
    api: '/admin/news',
    mode: 'paged',
    idField: 'slug',
    labelField: 'title',
    sortable: ['updated_at', 'created_at', 'published_at', 'slug'],
    schedulable: true,
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'coverId', type: 'media', kind: 'image' },
    ],
    translationFields: [
      { name: 'title', type: 'text', required: true, max: 250 },
      { name: 'summary', type: 'textarea', max: 400 },
      { name: 'body', type: 'rich', max: 20000 },
      ...SEO,
    ],
    roles: { create: EA, edit: EA, status: EA, publish: A, archive: EA },
  },
  {
    key: 'partnershipTypes',
    group: 'partnerships',
    path: 'partenariats/types',
    api: '/admin/partnerships/types',
    mode: 'paged',
    idField: 'slug',
    labelField: 'name',
    sortable: ['sort_order', 'updated_at', 'created_at', 'published_at', 'slug'],
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'icon', type: 'select', required: true, options: PARTNERSHIP_TYPE_ICONS, iconPreview: true },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'name', type: 'text', required: true, max: 120 },
      { name: 'description', type: 'textarea', max: 400 },
    ],
    roles: { create: EA, edit: EA, status: EA, publish: EA, archive: EA },
  },
  {
    key: 'partnershipAxes',
    group: 'partnerships',
    path: 'partenariats/axes',
    api: '/admin/partnerships/axes',
    mode: 'paged',
    idField: 'slug',
    labelField: 'title',
    sortable: ['sort_order', 'updated_at', 'created_at', 'published_at', 'slug'],
    fields: [
      { name: 'slug', type: 'slug', required: true, max: 80 },
      { name: 'icon', type: 'select', required: true, options: PARTNERSHIP_AXIS_ICONS, iconPreview: true },
      SORT_ORDER,
    ],
    translationFields: [
      { name: 'title', type: 'text', required: true, max: 160 },
      { name: 'description', type: 'textarea', max: 400 },
    ],
    roles: { create: EA, edit: EA, status: EA, publish: EA, archive: EA },
  },
]

/** Lecture seule pour tous ; traduction ouverte aux trois rôles. */
for (const resource of CONTENT_RESOURCES) {
  resource.roles.read = ALL
  resource.roles.translate = ALL
}

export function resourceByKey(key) {
  return CONTENT_RESOURCES.find((resource) => resource.key === key) ?? null
}

/** Ressources d'un groupe du menu (onglets de la liste). */
export function resourcesInGroup(group) {
  return CONTENT_RESOURCES.filter((resource) => resource.group === group)
}

export const can = (resource, action, role) => Boolean(resource?.roles[action]?.includes(role))

/**
 * Statuts proposés depuis le statut courant (règles des services de l'API) :
 * archiver selon `archive` ; publier, ou quitter « publié » autrement qu'en
 * archivant, selon `publish` ; brouillon ↔ révision selon `status`.
 */
export function allowedStatusTargets(resource, current, role) {
  if (!can(resource, 'status', role)) return []
  return CONTENT_STATUSES.filter((target) => {
    if (target === current) return false
    if (target === 'archived') return can(resource, 'archive', role)
    if (target === 'published' || current === 'published') return can(resource, 'publish', role)
    return true
  })
}

/** Le Traducteur ne modifie pas la langue de référence (assertCanEditLocale). */
export function canEditLocale(resource, locale, role) {
  if (!can(resource, 'translate', role)) return false
  return !(locale === REFERENCE_LOCALE && role === 'translator')
}

/** Traduction d'une langue, ou null. */
export function translationOf(item, locale) {
  return item?.translations?.find((t) => t.locale === locale) ?? null
}

/** Langues dont le champ principal (titre, nom, libellé) est rempli. */
export function completeLocales(resource, item) {
  const field = resource.translationFields.find((f) => f.required)?.name
  return CONTENT_LOCALES.filter((locale) => {
    const value = translationOf(item, locale)?.[field]
    return typeof value === 'string' && value.trim() !== ''
  })
}

/** Libellé affiché : langue demandée, puis référence, puis toute langue remplie. */
export function displayLabel(resource, item, locale) {
  const field = resource.labelField
  for (const candidate of [locale, REFERENCE_LOCALE, ...CONTENT_LOCALES]) {
    const value = translationOf(item, candidate)?.[field]
    if (typeof value === 'string' && value.trim()) return { text: value, locale: candidate }
  }
  return null
}
