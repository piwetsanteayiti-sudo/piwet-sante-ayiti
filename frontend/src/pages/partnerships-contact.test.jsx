import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ContactRateLimitError,
  ContactRejectedError,
  ContentNotFoundError,
  fetchFounder,
  fetchPartnerships,
  sendContactMessage,
} from '../services/api/content.js'
import { renderAt } from '../test/render.jsx'
import ContactPage from './ContactPage.jsx'
import PartnershipsPage from './PartnershipsPage.jsx'

vi.mock('../services/api/content.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchPartnerships: vi.fn(),
  fetchFounder: vi.fn(),
  sendContactMessage: vi.fn(),
}))

const entry = (slug, icon, label, extra = {}) => ({ slug, icon, label, description: null, locale: 'fr', fallback: false, ...extra })

const PARTNERSHIPS = {
  types: [
    entry('institutions-publiques', 'public-institutions', 'Institutions publiques', {
      description: 'Administrations et organismes publics.',
    }),
    entry('secteur-prive', 'private-sector', 'Secteur privé'),
  ],
  axes: [
    entry('renforcement-des-capacites', 'capacity-building', 'Renforcement des capacités'),
    entry('mise-en-oeuvre', 'program-implementation', 'Mise en œuvre de programmes de santé'),
  ],
}

beforeEach(() => {
  vi.resetAllMocks()
  fetchFounder.mockRejectedValue(new ContentNotFoundError('/founder'))
})

// =============================================================================
describe('PartnershipsPage (§ 9.1, § 9.2)', () => {
  it('chargement, puis types de partenaires et axes dans l’ordre de l’API ; CTA vers le formulaire', async () => {
    fetchPartnerships.mockResolvedValue(PARTNERSHIPS)
    renderAt('/fr/partenariats', <PartnershipsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Partenariats' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Chargement du contenu…')

    const partners = await screen.findByRole('region', { name: 'Nos partenaires' })
    expect(within(partners).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Institutions publiques',
      'Secteur privé',
    ])
    expect(within(partners).getByText('Administrations et organismes publics.')).toBeTruthy()

    const axes = screen.getByRole('region', { name: 'Axes de collaboration' })
    expect(within(axes).getAllByRole('listitem')).toHaveLength(2)

    const cta = screen.getByRole('link', { name: 'Devenir partenaire' })
    expect(cta.getAttribute('href')).toBe('/fr/contact?objet=partenariat')
    expect(fetchPartnerships).toHaveBeenCalledWith('fr', expect.anything())
  })

  it('texte en repli : marqué lang="fr" sur une page créole', async () => {
    fetchPartnerships.mockResolvedValue({
      types: [entry('a', 'hospitals', 'Hôpitaux et centres de santé', { fallback: true })],
      axes: [],
    })
    renderAt('/ht/partenariats', <PartnershipsPage />)
    const heading = await screen.findByRole('heading', { level: 3, name: 'Hôpitaux et centres de santé' })
    expect(heading.getAttribute('lang')).toBe('fr')
    expect(screen.queryByRole('region', { name: /Axes|Aks/ })).toBeNull()
  })

  it('aucun contenu publié : message vide, CTA conservé', async () => {
    fetchPartnerships.mockResolvedValue({ types: [], axes: [] })
    renderAt('/fr/partenariats', <PartnershipsPage />)
    expect(await screen.findByText('Les informations sur nos partenariats seront bientôt disponibles.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Devenir partenaire' })).toBeTruthy()
  })

  it('erreur : message et bouton Réessayer qui relance la requête', async () => {
    fetchPartnerships.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(PARTNERSHIPS)
    renderAt('/fr/partenariats', <PartnershipsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('region', { name: 'Nos partenaires' })).toBeTruthy()
    expect(fetchPartnerships).toHaveBeenCalledTimes(2)
  })
})

// =============================================================================
describe('ContactPage (§ 9.3, § 9.4)', () => {
  const fill = async (user, values) => {
    for (const [label, value] of Object.entries(values)) {
      const field = screen.getByLabelText(label, { exact: false })
      await user.clear(field)
      if (value) await user.type(field, value)
    }
  }
  const VALID = {
    'Nom complet': '  Marie Joseph ',
    'Adresse électronique': 'marie@exemple.ht',
    Organisation: 'Ministère de la Santé',
    Message: 'Nous souhaitons discuter d’un partenariat de recherche.',
  }

  it('formulaire : libellés, champs obligatoires, mention sans donnée de santé, champ piège caché', () => {
    renderAt('/fr/contact', <ContactPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeTruthy()
    for (const name of ['Nom complet', 'Adresse électronique', 'Organisation', 'Message']) {
      const field = screen.getByRole('textbox', { name: new RegExp(`^${name}`) })
      expect(field.required).toBe(true)
    }
    expect(screen.getByRole('combobox', { name: /^Objet/ })).toBeTruthy()
    expect(screen.getByText(/aucune donnée de santé/)).toBeTruthy()
    const message = screen.getByRole('textbox', { name: /^Message/ })
    expect(message.getAttribute('aria-describedby')).toMatch(/health/)

    const trap = document.querySelector('input[name="website"]')
    expect(trap.tabIndex).toBe(-1)
    expect(trap.closest('[aria-hidden="true"]')).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: 'Website' })).toBeNull()
  })

  it('objet présélectionné par ?objet=partenariat ; valeur inconnue ignorée', () => {
    const { unmount } = renderAt('/fr/contact?objet=partenariat', <ContactPage />)
    expect(screen.getByRole('combobox', { name: /^Objet/ }).value).toBe('partnership')
    unmount()
    renderAt('/fr/contact?objet=<script>', <ContactPage />)
    expect(screen.getByRole('combobox', { name: /^Objet/ }).value).toBe('general')
  })

  it('envoi vide : résumé d’erreurs focalisé, liens vers les champs, aria-invalid ; rien n’est envoyé', async () => {
    const user = userEvent.setup()
    renderAt('/fr/contact', <ContactPage />)
    await user.click(screen.getByRole('button', { name: 'Envoyer le message' }))

    const summary = await screen.findByRole('alert')
    expect(within(summary).getByRole('heading').textContent).toBe('Le formulaire contient 4 erreurs')
    await waitFor(() => expect(document.activeElement).toBe(summary))
    const links = within(summary).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual([
      'Indiquez votre nom complet.',
      'Indiquez votre adresse électronique.',
      'Indiquez le nom de votre organisation.',
      'Écrivez votre message.',
    ])
    const name = screen.getByRole('textbox', { name: /^Nom complet/ })
    expect(links[0].getAttribute('href')).toBe(`#${name.id}`)
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(name.getAttribute('aria-describedby')).textContent).toContain('Indiquez votre nom complet.')
    expect(sendContactMessage).not.toHaveBeenCalled()

    // Les erreurs se mettent à jour pendant la saisie après le premier envoi.
    await user.type(name, 'Marie')
    expect(name.value).toBe('Marie')
    expect(document.activeElement).toBe(name)
    expect(name.getAttribute('aria-invalid')).toBeNull()
    expect(within(screen.getByRole('alert')).getByRole('heading').textContent).toBe('Le formulaire contient 3 erreurs')
  })

  it('message trop court et e-mail invalide : messages précis avec les bornes', async () => {
    const user = userEvent.setup()
    renderAt('/fr/contact', <ContactPage />)
    await fill(user, { ...VALID, 'Adresse électronique': 'marie@', Message: 'Trop court.' })
    await user.click(screen.getByRole('button', { name: 'Envoyer le message' }))
    const summary = await screen.findByRole('alert')
    expect(within(summary).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Indiquez une adresse électronique valide, par exemple nom@exemple.org.',
      'Le message doit contenir au moins 20 caractères.',
    ])
  })

  it('envoi valide : textes rognés, langue de la page, confirmation focalisée avec la référence', async () => {
    const user = userEvent.setup()
    let resolve
    sendContactMessage.mockReturnValue(new Promise((r) => (resolve = r)))
    renderAt('/ht/contact?objet=partenariat', <ContactPage />)
    // Champs repérés par leur nom : le test ne dépend pas de la langue des libellés.
    const field = (name) => document.querySelector(`[name="${name}"]`)
    await user.type(field('fullName'), '  Marie Joseph ')
    await user.type(field('email'), 'marie@exemple.ht')
    await user.type(field('organization'), 'Ministè Sante')
    await user.type(field('message'), 'Nou ta renmen pale de yon patenarya rechèch.')
    const button = document.querySelector('button[type="submit"]')
    await user.click(button)

    expect(sendContactMessage).toHaveBeenCalledWith({
      fullName: 'Marie Joseph',
      email: 'marie@exemple.ht',
      organization: 'Ministè Sante',
      subject: 'partnership',
      message: 'Nou ta renmen pale de yon patenarya rechèch.',
      locale: 'ht',
      website: '',
    })
    // Pendant l'envoi : bouton marqué indisponible (il garde le focus), second clic sans effet.
    expect(button.getAttribute('aria-disabled')).toBe('true')
    await user.click(button)
    expect(sendContactMessage).toHaveBeenCalledTimes(1)

    resolve({ reference: 'C-1A2B3C4D' })
    await waitFor(() => expect(document.querySelector('.contact-success')).toBeTruthy())
    const confirmation = document.querySelector('.contact-success')
    expect(confirmation.getAttribute('role')).toBe('status')
    await waitFor(() => expect(document.activeElement).toBe(confirmation))
    expect(confirmation.textContent).toContain('C-1A2B3C4D')

    await user.click(within(confirmation).getByRole('button'))
    expect(field('fullName').value).toBe('')
    await waitFor(() => expect(document.activeElement).toBe(field('fullName')))
    expect(field('subject').value).toBe('general')
  })

  it('trop d’envois (429) : message focalisé, saisie conservée', async () => {
    const user = userEvent.setup()
    sendContactMessage.mockRejectedValue(new ContactRateLimitError())
    renderAt('/fr/contact', <ContactPage />)
    await fill(user, VALID)
    await user.click(screen.getByRole('button', { name: 'Envoyer le message' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('patienter une minute')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(screen.getByRole('textbox', { name: /^Organisation/ }).value).toBe('Ministère de la Santé')
  })

  it('refus (400) et erreur réseau : messages distincts', async () => {
    const user = userEvent.setup()
    sendContactMessage.mockRejectedValueOnce(new ContactRejectedError()).mockRejectedValueOnce(new Error('Network Error'))
    renderAt('/fr/contact', <ContactPage />)
    await fill(user, VALID)
    await user.click(screen.getByRole('button', { name: 'Envoyer le message' }))
    expect((await screen.findByRole('alert')).textContent).toContain('vérifiez les champs')
    await user.click(screen.getByRole('button', { name: 'Envoyer le message' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('votre saisie est conservée'))
  })

  it('coordonnées : valeurs par défaut sans paramètres du site ; bloc fondateur si le profil est publié', async () => {
    fetchFounder.mockResolvedValue({
      fullName: 'Guivemy-Fédelson SIJUSTE',
      role: 'Fondateur – Président-Directeur Général',
      education: [],
      shortBio: null,
      biography: null,
      profileUrl: null,
      locale: 'fr',
      fallback: false,
    })
    renderAt('/fr/contact', <ContactPage />)
    const details = screen.getByRole('region', { name: 'Nos coordonnées' })
    expect(within(details).getByRole('link', { name: 'piwetsanteayiti@gmail.com' }).getAttribute('href')).toBe(
      'mailto:piwetsanteayiti@gmail.com',
    )
    expect(within(details).getAllByRole('link', { name: /^\+/ })).toHaveLength(2)
    expect(await screen.findByText('Guivemy-Fédelson SIJUSTE')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voir son profil complet' }).getAttribute('href')).toBe('/fr/fondateur')
  })
})
