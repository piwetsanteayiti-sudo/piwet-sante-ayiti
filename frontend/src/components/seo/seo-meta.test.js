import { SITE_URL } from '../../config/site.js'
import { absoluteImageUrl, absoluteUrl, alternateOgLocales, documentTitle, isIsoDate, metaDescription } from './seo-meta.js'

describe('métadonnées SEO (M9)', () => {
  it('compose le titre du document avec le nom du site', () => {
    expect(documentTitle('Nos services')).toBe('Nos services | PIWÈT SANTE AYITI')
    expect(documentTitle('  Santé \n publique ')).toBe('Santé publique | PIWÈT SANTE AYITI')
    expect(documentTitle('')).toBe('PIWÈT SANTE AYITI')
    expect(documentTitle('PIWÈT SANTE AYITI')).toBe('PIWÈT SANTE AYITI')
  })

  it('ramène la description à une ligne de 160 caractères au plus, coupée sur un mot', () => {
    expect(metaDescription(' Une  description\ncourte. ')).toBe('Une description courte.')
    const long = metaDescription('mot, '.repeat(60))
    expect(long.length).toBeLessThanOrEqual(160)
    expect(long.endsWith('mot…')).toBe(true)
    expect(metaDescription(null)).toBe('')
  })

  it('accepte une image https ou un chemin du site, refuse le reste', () => {
    expect(absoluteImageUrl('https://projet.supabase.co/storage/v1/object/public/public-site-media/a.webp')).toBe(
      'https://projet.supabase.co/storage/v1/object/public/public-site-media/a.webp',
    )
    expect(absoluteImageUrl('/assets/partage.png')).toBe(`${SITE_URL}/assets/partage.png`)
    for (const bad of ['http://exemple.org/a.png', 'javascript:alert(1)', '//exemple.org/a.png', 'data:image/png;base64,AA', 'https://a.org/"x', '', null]) {
      expect(absoluteImageUrl(bad)).toBeNull()
    }
  })

  it('donne l’adresse absolue sans barre finale et les autres langues Open Graph', () => {
    expect(absoluteUrl('/fr/services/')).toBe(`${SITE_URL}/fr/services`)
    expect(absoluteUrl('/')).toBe(`${SITE_URL}/`)
    expect(alternateOgLocales('ht')).toEqual(['fr_FR', 'es_ES', 'en_US'])
  })

  it('n’accepte qu’une date ISO pour la date de publication', () => {
    expect(isIsoDate('2026-03-02')).toBe(true)
    expect(isIsoDate('2026-03-02T15:00:00.000Z')).toBe(true)
    expect(isIsoDate('2026-03-02T15:00:00+01:00')).toBe(true)
    expect(isIsoDate('2 mars 2026')).toBe(false)
    expect(isIsoDate('2026-03-02"><script>')).toBe(false)
    expect(isIsoDate(undefined)).toBe(false)
  })
})
