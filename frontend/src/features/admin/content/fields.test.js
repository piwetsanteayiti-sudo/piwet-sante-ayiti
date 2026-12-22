import { basePayload, fieldError, formErrors, initialForm, toFormValue, translationPayload } from './fields.js'
import { resourceByKey } from './resources.js'

const publications = resourceByKey('publications')
const field = (resource, name) => [...resource.fields, ...resource.translationFields].find((f) => f.name === name)

describe('contrôle des champs (règles des DTO)', () => {
  it('slug, DOI, date, https, chemin', () => {
    expect(fieldError(field(publications, 'slug'), 'Rapport 2026')).toBe('slug')
    expect(fieldError(field(publications, 'slug'), 'rapport-2026')).toBeNull()
    expect(fieldError(field(publications, 'doi'), 'doi:10.1/x')).toBe('doi')
    expect(fieldError(field(publications, 'doi'), '')).toBeNull()
    expect(fieldError(field(publications, 'publicationDate'), '2026-13-40')).toBe('date')
    expect(fieldError(field(resourceByKey('founder'), 'profileUrl'), 'http://exemple.org')).toBe('https')
    expect(fieldError(field(resourceByKey('founder'), 'profileUrl'), 'javascript:alert(1)')).toBe('https')
    expect(fieldError(field(resourceByKey('navigation'), 'route'), '/fr/A Propos')).toBe('route')
  })

  it('longueur, nombres, listes', () => {
    expect(fieldError(field(publications, 'title'), 'x'.repeat(251))).toBe('tooLong')
    expect(fieldError(field(publications, 'title'), '   ')).toBe('required')
    expect(fieldError(field(resourceByKey('pages'), 'sortOrder'), '10001')).toBe('range')
    expect(fieldError(field(resourceByKey('pages'), 'sortOrder'), '1.5')).toBe('integer')
    const keywords = Array.from({ length: 21 }, (_, i) => `mot${i}`).join(', ')
    expect(fieldError(field(publications, 'keywords'), keywords)).toBe('tooManyItems')
  })

  it('formErrors : seulement les champs en erreur', () => {
    const errors = formErrors(publications.fields, { slug: 'ok', type: '', publicationDate: '2026-01-01', authors: '' })
    expect(errors).toEqual({ type: 'required', authors: 'required' })
  })
})

describe('corps envoyés à l’API', () => {
  const original = {
    slug: 'rapport',
    type: 'study',
    publicationDate: '2026-01-15',
    authors: 'A. Auteur',
    keywords: ['santé', 'Haïti'],
    doi: '10.1234/abcd',
    license: null,
  }

  it('création : champs remplis seulement', () => {
    const form = { ...initialForm(publications.fields, null), slug: 'nouveau', type: 'study', publicationDate: '2026-02-01', authors: 'B' }
    expect(basePayload(publications.fields, form, null)).toEqual({
      slug: 'nouveau',
      type: 'study',
      publicationDate: '2026-02-01',
      authors: 'B',
      keywords: [],
    })
  })

  it('modification : champs changés seulement ; DOI vidé → null', () => {
    const form = { ...initialForm(publications.fields, original), authors: 'A. Auteur, C. Autre', doi: '' }
    expect(basePayload(publications.fields, form, original)).toEqual({ authors: 'A. Auteur, C. Autre', doi: null })
    expect(basePayload(publications.fields, initialForm(publications.fields, original), original)).toEqual({})
  })

  it('modification : jamais un champ figé à la création', () => {
    const values = resourceByKey('values')
    const item = { code: 'equite', icon: 'equity', sortOrder: 1 }
    const form = { ...initialForm(values.fields, item), code: 'autre', sortOrder: '2' }
    expect(basePayload(values.fields, form, item)).toEqual({ sortOrder: 2 })
  })

  it('médias : id UUID seulement ; couverture retirée → null ; PDF choisi envoyé', () => {
    const coverId = field(publications, 'coverId')
    expect(fieldError(coverId, 'pas-un-uuid')).toBe('media')
    expect(fieldError(coverId, '')).toBeNull()
    const cover = '22222222-2222-4222-8222-222222222222'
    const pdf = '33333333-3333-4333-8333-333333333333'
    const item = { ...original, coverId: cover, pdfId: null }
    const form = { ...initialForm(publications.fields, item), coverId: '', pdfId: pdf }
    expect(basePayload(publications.fields, form, item)).toEqual({ coverId: null, pdfId: pdf })
    // Création : un média non choisi n'est pas envoyé.
    const created = { ...initialForm(publications.fields, null), slug: 'n', type: 'study', publicationDate: '2026-02-01', authors: 'B' }
    expect(basePayload(publications.fields, created, null)).not.toHaveProperty('coverId')
  })

  it('traduction : facultatif vide → null, formation en liste', () => {
    const founder = resourceByKey('founder')
    const form = { role: ' Fondateur ', education: 'MPH\n\nPhD ', shortBio: '', biography: '<p>Texte</p>' }
    expect(translationPayload(founder.translationFields, form)).toEqual({
      role: 'Fondateur',
      education: ['MPH', 'PhD'],
      shortBio: null,
      biography: '<p>Texte</p>',
    })
    expect(toFormValue(founder.translationFields[1], ['MPH', 'PhD'])).toBe('MPH\nPhD')
  })
})
