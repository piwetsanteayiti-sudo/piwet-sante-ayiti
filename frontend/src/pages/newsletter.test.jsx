import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NewsletterTeaser } from '../components/home/HomeSections.jsx'
import {
  NewsletterInvalidLinkError,
  confirmNewsletter,
  subscribeNewsletter,
  unsubscribeNewsletter,
} from '../services/api/newsletter.js'
import { renderAt } from '../test/render.jsx'
import NewsletterConfirmPage from './NewsletterConfirmPage.jsx'
import NewsletterUnsubscribePage from './NewsletterUnsubscribePage.jsx'

vi.mock('../services/api/newsletter.js', async (importOriginal) => ({
  ...(await importOriginal()),
  subscribeNewsletter: vi.fn(),
  confirmNewsletter: vi.fn(),
  unsubscribeNewsletter: vi.fn(),
}))

const TOKEN = 'T'.repeat(43)

beforeEach(() => {
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('Formulaire d’inscription de l’accueil (M8)', () => {
  it('infolettre désactivée : « bientôt disponible », aucun formulaire', () => {
    renderAt('/fr', <NewsletterTeaser enabled={false} locale="fr" />)
    expect(screen.getByText('Inscription bientôt disponible')).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('contrôle la saisie avant envoi : adresse et consentement obligatoires', async () => {
    const user = userEvent.setup()
    renderAt('/fr', <NewsletterTeaser enabled locale="fr" />)
    await user.click(screen.getByRole('button', { name: 'S’inscrire' }))
    expect(screen.getByText('Saisissez votre adresse e-mail.')).toBeTruthy()
    expect(screen.getByText('Cochez la case pour accepter de recevoir l’infolettre.')).toBeTruthy()
    expect(screen.getByLabelText('Votre adresse e-mail').getAttribute('aria-invalid')).toBe('true')
    expect(subscribeNewsletter).not.toHaveBeenCalled()
  })

  it('envoie adresse, langue et champ piège ; message identique que l’adresse soit connue ou non', async () => {
    subscribeNewsletter.mockResolvedValue({ status: 'pending' })
    const user = userEvent.setup()
    renderAt('/ht', <NewsletterTeaser enabled locale="ht" />)
    expect(screen.getByRole('checkbox').checked).toBe(false)
    await user.type(screen.getByLabelText('Adrès imèl ou'), '  marie@exemple.org ')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Enskri' }))
    expect(subscribeNewsletter).toHaveBeenCalledWith({ email: 'marie@exemple.org', locale: 'ht', website: '' })
    expect(await screen.findByRole('status')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Si adrès sa a poko enskri')
  })

  it('affiche un message adapté en cas d’échec, en gardant la saisie', async () => {
    const { NewsletterRateLimitError } = await import('../services/api/newsletter.js')
    subscribeNewsletter.mockRejectedValue(new NewsletterRateLimitError())
    const user = userEvent.setup()
    renderAt('/fr', <NewsletterTeaser enabled locale="fr" />)
    await user.type(screen.getByLabelText('Votre adresse e-mail'), 'marie@exemple.org')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'S’inscrire' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Trop de demandes en peu de temps. Réessayez dans une minute.')
    expect(screen.getByLabelText('Votre adresse e-mail').value).toBe('marie@exemple.org')
  })
})

describe('Pages des liens de l’e-mail (M8)', () => {
  it('confirmation : jeton lu dans le fragment puis effacé de l’adresse, action au clic seulement', async () => {
    confirmNewsletter.mockResolvedValue({ status: 'confirmed' })
    window.history.replaceState(null, '', `/fr/infolettre/confirmation#jeton=${TOKEN}`)
    const user = userEvent.setup()
    renderAt('/fr/infolettre/confirmation', <NewsletterConfirmPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Confirmer mon inscription' })).toBeTruthy()
    expect(window.location.hash).toBe('')
    expect(confirmNewsletter).not.toHaveBeenCalled()
    expect(document.head.querySelector('meta[name="robots"]').getAttribute('content')).toBe('noindex, follow')
    await user.click(screen.getByRole('button', { name: 'Confirmer mon inscription' }))
    expect(confirmNewsletter).toHaveBeenCalledWith(TOKEN)
    expect((await screen.findByRole('status')).textContent).toContain('Votre inscription est confirmée')
  })

  it('désabonnement : lien invalide ou expiré annoncé', async () => {
    unsubscribeNewsletter.mockRejectedValue(new NewsletterInvalidLinkError())
    window.history.replaceState(null, '', `/en/infolettre/desabonnement#jeton=${TOKEN}`)
    const user = userEvent.setup()
    renderAt('/en/infolettre/desabonnement', <NewsletterUnsubscribePage />)
    await user.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    expect(unsubscribeNewsletter).toHaveBeenCalledWith(TOKEN)
    expect((await screen.findByRole('alert')).textContent).toContain('This link is not valid')
  })

  it('lien sans jeton valide : aucun appel, message « lien invalide »', async () => {
    window.history.replaceState(null, '', '/fr/infolettre/confirmation#jeton=abc')
    const user = userEvent.setup()
    renderAt('/fr/infolettre/confirmation', <NewsletterConfirmPage />)
    await user.click(screen.getByRole('button', { name: 'Confirmer mon inscription' }))
    expect(confirmNewsletter).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('n’est pas valide')
  })
})
