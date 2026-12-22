import {
  acceptFor,
  canMedia,
  checkFile,
  formatBytes,
  mediaKind,
  readMediaParams,
  safeMediaUrl,
  usageLink,
} from './media-logic.js'

const file = (name, type, size = 1000) => ({ name, type, size })
const MB = 1024 * 1024

describe('droits sur les médias (matrice, ligne « Médias »)', () => {
  it('lecture : trois rôles ; dépôt et texte alternatif : Éditeur et Administrateur ; suppression : Administrateur', () => {
    for (const role of ['admin', 'editor', 'translator']) expect(canMedia('read', role)).toBe(true)
    expect(canMedia('upload', 'translator')).toBe(false)
    expect(canMedia('upload', 'editor')).toBe(true)
    expect(canMedia('edit', 'translator')).toBe(false)
    expect(canMedia('delete', 'editor')).toBe(false)
    expect(canMedia('delete', 'admin')).toBe(true)
    expect(canMedia('read', 'visitor')).toBe(false)
    expect(canMedia('read', undefined)).toBe(false)
  })
})

describe('contrôle des fichiers avant envoi', () => {
  it('accepte WebP, JPEG (.jpg, .jpeg), PNG et PDF', () => {
    expect(checkFile(file('a.webp', 'image/webp'))).toBeNull()
    expect(checkFile(file('a.JPEG', 'image/jpeg'))).toBeNull()
    expect(checkFile(file('a.jpg', 'image/jpeg'))).toBeNull()
    expect(checkFile(file('a.png', 'image/png'))).toBeNull()
    expect(checkFile(file('a.pdf', 'application/pdf'))).toBeNull()
  })

  it('refuse SVG, type et extension discordants, double extension', () => {
    expect(checkFile(file('logo.svg', 'image/svg+xml'))).toBe('type')
    expect(checkFile(file('logo.png', 'image/svg+xml'))).toBe('type')
    expect(checkFile(file('photo.pdf', 'image/png'))).toBe('type')
    expect(checkFile(file('image.png.svg', 'image/png'))).toBe('type')
    expect(checkFile(file('sans-extension', 'image/png'))).toBe('type')
    expect(checkFile(null)).toBe('required')
  })

  it('catégorie imposée par le sélecteur, taille par type, fichier vide', () => {
    expect(checkFile(file('a.pdf', 'application/pdf'), 'image')).toBe('notImage')
    expect(checkFile(file('a.png', 'image/png'), 'pdf')).toBe('notPdf')
    expect(checkFile(file('a.png', 'image/png', 5 * MB + 1))).toBe('imageTooLarge')
    expect(checkFile(file('a.png', 'image/png', 5 * MB))).toBeNull()
    expect(checkFile(file('a.pdf', 'application/pdf', 20 * MB + 1))).toBe('pdfTooLarge')
    expect(checkFile(file('a.pdf', 'application/pdf', 0))).toBe('empty')
  })

  it('attribut accept par catégorie, sans SVG', () => {
    expect(acceptFor('pdf')).toBe('application/pdf,.pdf')
    expect(acceptFor('image')).toContain('image/webp')
    expect(acceptFor('image')).not.toContain('pdf')
    expect(acceptFor()).not.toContain('svg')
    expect(mediaKind('application/pdf')).toBe('pdf')
    expect(mediaKind('image/svg+xml')).toBeNull()
  })
})

describe('URL des fichiers (CLAUDE.md règle 5)', () => {
  it('https seulement (http pour un Supabase local)', () => {
    expect(safeMediaUrl('https://projet.supabase.co/storage/v1/object/sign/x.png?token=a')).toBe(
      'https://projet.supabase.co/storage/v1/object/sign/x.png?token=a',
    )
    expect(safeMediaUrl('http://127.0.0.1:54321/storage/v1/object/public/x.png')).not.toBeNull()
    expect(safeMediaUrl('http://exemple.org/x.png')).toBeNull()
    expect(safeMediaUrl('javascript:alert(1)')).toBeNull()
    expect(safeMediaUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull()
    expect(safeMediaUrl('/relatif.png')).toBeNull()
    expect(safeMediaUrl(null)).toBeNull()
  })
})

describe('liens et paramètres', () => {
  const ID = '11111111-1111-4111-8111-111111111111'

  it('utilisation → éditeur du contenu', () => {
    expect(usageLink({ resource: 'publications', id: ID })).toBe(`/admin/publications/${ID}`)
    expect(usageLink({ resource: 'news', id: ID })).toBe(`/admin/actualites/${ID}`)
    expect(usageLink({ resource: 'expertise', id: ID })).toBe(`/admin/expertise/domaines/${ID}`)
    expect(usageLink({ resource: 'founder', id: 'f1' })).toBe('/admin/a-propos/fondateur')
    expect(usageLink({ resource: 'news', id: '../../x' })).toBeNull()
    expect(usageLink({ resource: 'inconnu', id: ID })).toBeNull()
  })

  it('page et catégorie lues dans l’URL, ramenées aux valeurs permises', () => {
    expect(readMediaParams(new URLSearchParams('page=3&kind=pdf'))).toEqual({ page: 3, kind: 'pdf' })
    expect(readMediaParams(new URLSearchParams('page=-1&kind=svg'))).toEqual({ page: 1, kind: null })
    expect(readMediaParams(new URLSearchParams('page=abc'))).toEqual({ page: 1, kind: null })
  })

  it('tailles lisibles', () => {
    expect(formatBytes(512)).toBe('512 o')
    expect(formatBytes(2048)).toBe('2 Ko')
    expect(formatBytes(5 * MB)).toBe('5 Mo')
    expect(formatBytes(undefined)).toBe('—')
  })
})
