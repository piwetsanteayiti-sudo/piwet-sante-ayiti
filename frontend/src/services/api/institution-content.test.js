import { apiClient } from './client.js'
import {
  ContentNotFoundError,
  InvalidApiResponseError,
  fetchFounder,
  fetchPage,
  parseAbout,
  parseFounder,
} from './content.js'
import { sanitizeRichHtml } from '../../components/rich-text-sanitize.js'

describe('API institution : réponses vérifiées', () => {
  let get
  beforeEach(() => {
    get = vi.spyOn(apiClient, 'get')
  })
  afterEach(() => vi.restoreAllMocks())

  it('404 de l’API → ContentNotFoundError (contenu non publié)', async () => {
    get.mockRejectedValue(Object.assign(new Error('404'), { response: { status: 404 } }))
    await expect(fetchFounder('fr')).rejects.toBeInstanceOf(ContentNotFoundError)
  })

  it('autre erreur → erreur transmise telle quelle (état « erreur »)', async () => {
    get.mockRejectedValue(Object.assign(new Error('500'), { response: { status: 500 } }))
    await expect(fetchPage('accueil', 'fr')).rejects.not.toBeInstanceOf(ContentNotFoundError)
  })

  it('page HTML renvoyée à la place du JSON → rejetée', async () => {
    get.mockResolvedValue({ data: '<!DOCTYPE html><html></html>' })
    await expect(fetchPage('accueil', 'fr')).rejects.toBeInstanceOf(InvalidApiResponseError)
  })

  it('le slug est encodé dans l’URL', async () => {
    get.mockResolvedValue({ data: { slug: 'a', title: 't' } })
    await fetchPage('a/../admin', 'fr')
    expect(get).toHaveBeenCalledWith('/pages/a%2F..%2Fadmin', expect.anything())
  })
})

describe('parseAbout / parseFounder', () => {
  it('écarte les éléments mal formés sans faire échouer la page', () => {
    const about = parseAbout({
      intro: { slug: 'a-propos' },
      sections: [{ slug: 'histoire', title: 'Notre histoire', locale: 'fr' }, null, 'x'],
      values: [{ code: 'x', label: 'Équité' }, { code: 'y' }],
      governance: [{ code: 'ag', name: 'AG', children: [{ code: 'c' }, { code: 'ca', name: 'CA' }] }],
    })
    expect(about.intro).toBeNull()
    expect(about.sections.map((s) => s.slug)).toEqual(['histoire'])
    expect(about.values.map((v) => v.code)).toEqual(['x'])
    expect(about.governance[0].children.map((c) => c.code)).toEqual(['ca'])
  })

  it('n’accepte qu’un lien de profil https', () => {
    const base = { fullName: 'A', role: 'B' }
    expect(parseFounder({ ...base, profileUrl: 'javascript:alert(1)' }).profileUrl).toBeNull()
    expect(parseFounder({ ...base, profileUrl: 'http://exemple.org' }).profileUrl).toBeNull()
    expect(parseFounder({ ...base, profileUrl: 'https://exemple.org' }).profileUrl).toBe('https://exemple.org')
  })
})

describe('sanitizeRichHtml (DOMPurify, CLAUDE.md règle 5)', () => {
  it.each([
    ['<p>ok<script>alert(1)</script></p>', '<p>ok</p>'],
    ['<p onclick="x()" style="color:red">ok</p>', '<p>ok</p>'],
    ['<img src=x onerror=alert(1)>', ''],
    ['<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href="http://exemple.org">x</a>', '<a>x</a>'],
    ['<a href="https://exemple.org">x</a>', '<a href="https://exemple.org" rel="noopener noreferrer" target="_blank">x</a>'],
  ])('%s', (input, expected) => {
    expect(sanitizeRichHtml(input)).toBe(expected)
  })
})
