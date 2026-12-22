import routes from '../../../routes.js'
import {
  CONTENT_RESOURCES,
  allowedStatusTargets,
  can,
  canEditLocale,
  completeLocales,
  displayLabel,
  resourceByKey,
} from './resources.js'

const FIELD_TYPES = ['slug', 'text', 'textarea', 'rich', 'int', 'select', 'bool', 'date', 'route', 'doi', 'https', 'list', 'parent', 'media']

describe('descripteurs des contenus', () => {
  it('11 contenus, chemins et clés uniques, champs de types connus', () => {
    expect(CONTENT_RESOURCES).toHaveLength(11)
    expect(new Set(CONTENT_RESOURCES.map((r) => r.key)).size).toBe(11)
    expect(new Set(CONTENT_RESOURCES.map((r) => r.path)).size).toBe(11)
    for (const resource of CONTENT_RESOURCES) {
      expect(resource.api, resource.key).toMatch(/^\/admin\//)
      for (const field of resource.fields.filter((f) => f.type === 'media')) {
        expect(['image', 'pdf'], `${resource.key}.${field.name}`).toContain(field.kind)
      }
      for (const field of [...resource.fields, ...resource.translationFields]) {
        expect(FIELD_TYPES, `${resource.key}.${field.name}`).toContain(field.type)
      }
      // Le premier champ traduit est le champ principal, obligatoire.
      expect(resource.translationFields[0].required, resource.key).toBe(true)
    }
  })

  it('chaque contenu a ses routes (liste et éditeur, ou éditeur seul pour le fondateur)', () => {
    const ids = []
    const walk = (list) => list.forEach((r) => (ids.push(r.id), r.children && walk(r.children)))
    walk(routes)
    for (const resource of CONTENT_RESOURCES) {
      expect(ids).toContain(`admin-edit-${resource.key}`)
      if (resource.mode !== 'single') expect(ids).toContain(`admin-list-${resource.key}`)
    }
  })
})

describe('matrice des permissions (affichage)', () => {
  it('création : selon la matrice', () => {
    expect(can(resourceByKey('pages'), 'create', 'editor')).toBe(true)
    expect(can(resourceByKey('expertise'), 'create', 'editor')).toBe(false)
    expect(can(resourceByKey('navigation'), 'create', 'editor')).toBe(false)
    expect(can(resourceByKey('founder'), 'create', 'admin')).toBe(false)
    for (const resource of CONTENT_RESOURCES) expect(can(resource, 'create', 'translator'), resource.key).toBe(false)
  })

  it('Traducteur : aucun changement de statut, traduction hors français', () => {
    const pages = resourceByKey('pages')
    expect(allowedStatusTargets(pages, 'draft', 'translator')).toEqual([])
    expect(canEditLocale(pages, 'ht', 'translator')).toBe(true)
    expect(canEditLocale(pages, 'fr', 'translator')).toBe(false)
    expect(canEditLocale(pages, 'fr', 'editor')).toBe(true)
  })

  it('actualités et publications : l’Éditeur ne publie ni ne dépublie, mais archive', () => {
    for (const key of ['news', 'publications']) {
      const resource = resourceByKey(key)
      expect(allowedStatusTargets(resource, 'draft', 'editor')).toEqual(['review', 'archived'])
      expect(allowedStatusTargets(resource, 'published', 'editor')).toEqual(['archived'])
      expect(allowedStatusTargets(resource, 'draft', 'admin')).toEqual(['review', 'published', 'archived'])
    }
  })

  it('domaines, services, à propos : l’Éditeur publie mais n’archive pas', () => {
    for (const key of ['expertise', 'services', 'values', 'governance']) {
      const resource = resourceByKey(key)
      expect(allowedStatusTargets(resource, 'draft', 'editor'), key).toEqual(['review', 'published'])
      expect(allowedStatusTargets(resource, 'published', 'admin'), key).toEqual(['draft', 'review', 'archived'])
    }
  })

  it('navigation et fondateur : statut réservé à l’Administrateur', () => {
    expect(allowedStatusTargets(resourceByKey('navigation'), 'draft', 'editor')).toEqual([])
    expect(allowedStatusTargets(resourceByKey('founder'), 'draft', 'editor')).toEqual([])
    expect(allowedStatusTargets(resourceByKey('founder'), 'archived', 'admin')).toEqual(['draft', 'review', 'published'])
  })
})

describe('traductions', () => {
  const pages = resourceByKey('pages')
  const item = {
    translations: [
      { locale: 'fr', title: 'À propos' },
      { locale: 'ht', title: '  ' },
      { locale: 'en', title: 'About' },
    ],
  }

  it('langues complètes : champ principal rempli', () => {
    expect(completeLocales(pages, item)).toEqual(['fr', 'en'])
  })

  it('libellé : langue demandée, sinon français', () => {
    expect(displayLabel(pages, item, 'en')).toEqual({ text: 'About', locale: 'en' })
    expect(displayLabel(pages, item, 'ht')).toEqual({ text: 'À propos', locale: 'fr' })
    expect(displayLabel(pages, { translations: [] }, 'fr')).toBeNull()
  })
})
