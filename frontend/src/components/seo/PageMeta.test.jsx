import { SITE_URL } from '../../config/site.js'
import { renderAt } from '../../test/render.jsx'
import { PageMeta } from './PageMeta.jsx'

const meta = (attr, name) => document.head.querySelector(`meta[${attr}="${name}"]`)?.getAttribute('content')
const metas = (attr, name) => [...document.head.querySelectorAll(`meta[${attr}="${name}"]`)].map((m) => m.getAttribute('content'))

describe('PageMeta (§ 18.4)', () => {
  it('pose titre, description, Open Graph et carte de partage dans la langue de la page', () => {
    renderAt('/ht/sevis', <PageMeta title="Sèvis nou yo" description="Desktipsyon sèvis yo." />)
    expect(document.title).toBe('Sèvis nou yo | PIWÈT SANTE AYITI')
    expect(meta('name', 'description')).toBe('Desktipsyon sèvis yo.')
    expect(meta('property', 'og:title')).toBe('Sèvis nou yo')
    expect(meta('property', 'og:type')).toBe('website')
    expect(meta('property', 'og:url')).toBe(`${SITE_URL}/ht/sevis`)
    expect(meta('property', 'og:locale')).toBe('ht_HT')
    expect(metas('property', 'og:locale:alternate')).toEqual(['fr_FR', 'es_ES', 'en_US'])
    expect(meta('property', 'og:site_name')).toBe('PIWÈT SANTE AYITI')
    expect(meta('name', 'twitter:card')).toBe('summary_large_image')
    expect(meta('name', 'robots')).toBeUndefined()
  })

  it('utilise l’image de partage par défaut (1200 × 630) et la description du site par défaut', () => {
    renderAt('/fr', <PageMeta title="Contact" />)
    expect(meta('property', 'og:image')).toMatch(new RegExp(`^${SITE_URL}/.*piwet-sante-ayiti-partage.*\\.png$`))
    expect(meta('property', 'og:image:width')).toBe('1200')
    expect(meta('property', 'og:image:height')).toBe('630')
    expect(meta('name', 'description')).toBe(
      'Organisation de consultation et de recherche au service du renforcement du système de santé haïtien.',
    )
  })

  it('article : couverture https, date de publication vérifiée', () => {
    renderAt(
      '/fr/actualites/atelier',
      <PageMeta
        title="Atelier"
        description="Résumé"
        image={{ src: 'https://projet.supabase.co/storage/v1/object/public/public-site-media/a.webp', alt: 'Atelier' }}
        type="article"
        publishedTime="2026-03-02T15:00:00.000Z"
      />,
    )
    expect(meta('property', 'og:type')).toBe('article')
    expect(meta('property', 'og:image')).toBe('https://projet.supabase.co/storage/v1/object/public/public-site-media/a.webp')
    expect(meta('property', 'og:image:alt')).toBe('Atelier')
    expect(meta('property', 'og:image:width')).toBeUndefined()
    expect(meta('property', 'article:published_time')).toBe('2026-03-02T15:00:00.000Z')
  })

  it('remplace une couverture non https par l’image par défaut et ignore une date invalide', () => {
    renderAt(
      '/fr/actualites/x',
      <PageMeta title="X" image={{ src: 'javascript:alert(1)', alt: 'x' }} type="article" publishedTime="demain" />,
    )
    expect(meta('property', 'og:image')).toMatch(/piwet-sante-ayiti-partage/)
    expect(meta('property', 'article:published_time')).toBeUndefined()
  })

  it('titre de document personnalisé (accueil) et exclusion de l’indexation', () => {
    renderAt('/en', <PageMeta documentTitle="PIWÈT SANTE AYITI | Knowledge" noindex />)
    expect(document.title).toBe('PIWÈT SANTE AYITI | Knowledge')
    expect(meta('property', 'og:title')).toBe('PIWÈT SANTE AYITI')
    expect(meta('name', 'robots')).toBe('noindex, follow')
  })
})
