import { expect, test } from '@playwright/test'

/**
 * Parcours utilisateur principal du cahier (§ 10.3), en français.
 * Chaque étape vérifie la « réponse attendue de la plateforme ».
 * Données : jeu d'essai de l'environnement de recette, jamais la production.
 */
test.describe('Parcours principal (§ 10.3)', () => {
  test('1. Accueil : langue active, message institutionnel, accès rapides', async ({ page }) => {
    await page.goto('/fr')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    const langue = page.getByRole('navigation', { name: 'Choisir la langue', exact: true })
    await expect(langue.getByRole('link', { name: 'Français' })).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('La connaissance pour transformer la santé.')
    const main = page.getByRole('main')
    await expect(main.getByRole('link', { name: /Découvrir nos services/ })).toHaveAttribute('href', '/fr/services')
    await expect(main.getByRole('link', { name: 'Consulter nos publications' })).toHaveAttribute('href', '/fr/publications')
    await expect(main.getByRole('link', { name: 'Voir tous les domaines' })).toHaveAttribute('href', '/fr/expertise')
    // Contact accessible depuis l'en-tête et le pied de page (§ 10.4).
    await expect(page.locator('header a[href="/fr/contact"]').first()).toBeVisible()
    await expect(page.locator('footer a[href="/fr/contact"]').first()).toBeVisible()
  })

  test('2. Expertise puis service : fiche détaillée avec CTA de contact', async ({ page }) => {
    await page.goto('/fr')
    await page.getByRole('main').getByRole('link', { name: 'Voir tous les domaines' }).click()
    await expect(page).toHaveURL(/\/fr\/expertise$/)
    const carte = page.getByRole('main').locator('a[href^="/fr/expertise/"]').first()
    const nom = (await carte.getAttribute('href')).split('/').pop()
    await carte.click()
    await expect(page).toHaveURL(new RegExp(`/fr/expertise/${nom}$`))
    await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty()
    await expect(page.getByRole('navigation', { name: 'Fil d’Ariane' }).or(page.getByRole('navigation', { name: "Fil d'Ariane" }))).toBeVisible()
    const cta = page.getByRole('main').getByRole('link', { name: 'Nous contacter' })
    await expect(cta).toHaveAttribute('href', /^\/fr\/contact/)

    await page.goto('/fr/services')
    await page.getByRole('main').locator('a[href^="/fr/services/"]').first().click()
    await expect(page).toHaveURL(/\/fr\/services\/[a-z0-9-]+$/)
    await expect(page.getByRole('main').getByRole('link', { name: 'Nous contacter' })).toHaveAttribute('href', /^\/fr\/contact/)
  })

  test('3. Publications : filtrer, ouvrir la fiche, PDF public', async ({ page, request }) => {
    await page.goto('/fr/publications')
    const filtre = page.getByRole('main').locator('a[href="/fr/publications?category=scientific-article"]')
    const compteur = Number((await filtre.textContent()).match(/\((\d+)\)/)?.[1])
    await filtre.click()
    await expect(page).toHaveURL(/category=scientific-article/)
    const fiches = page.getByRole('main').locator('a[href^="/fr/publications/"]').filter({ hasNot: page.locator('[href*="?"]') })
    await expect.poll(async () => new Set(await fiches.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).size).toBe(compteur)

    await fiches.first().click()
    await expect(page).toHaveURL(/\/fr\/publications\/[a-z0-9-]+$/)
    await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty()

    // PDF public : lien de téléchargement, réponse PDF. L'environnement de démo
    // ne sert aucun fichier (pdf = null) : l'étape est alors signalée, pas validée.
    const pdf = page.getByRole('main').locator('a[href$=".pdf"], a[download]').first()
    if ((await pdf.count()) === 0) {
      test.info().annotations.push({ type: 'non vérifié', description: 'aucun PDF servi par cet environnement' })
      return
    }
    const reponse = await request.get(await pdf.getAttribute('href'))
    expect(reponse.status()).toBe(200)
    expect(reponse.headers()['content-type']).toContain('application/pdf')
  })

  test('4. Partenariats : types de partenaires et axes de collaboration', async ({ page }) => {
    await page.goto('/fr')
    await page.getByRole('main').getByRole('link', { name: 'Partenariats institutionnels' }).click()
    await expect(page).toHaveURL(/\/fr\/partenariats$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Partenariats')
    await expect(page.getByRole('heading', { name: 'Nos partenaires' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Collaborons pour améliorer la santé' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: /Devenir partenaire/ })).toHaveAttribute('href', '/fr/contact?objet=partenariat')
  })

  test('5. Contact : validation, envoi, confirmation', async ({ page }) => {
    await page.goto('/fr/contact')
    const formulaire = page.locator('form.contact-form')
    // Champs obligatoires : refus avant envoi, erreurs annoncées.
    await formulaire.getByRole('button', { name: /Envoyer/ }).click()
    await expect(page.locator('.contact-errors[role="alert"]')).toBeVisible()

    await formulaire.locator('[name="fullName"]').fill('Personne Essai')
    await formulaire.locator('[name="email"]').fill('essai@example.invalid')
    await formulaire.locator('[name="organization"]').fill('Organisation [ESSAI]')
    const sujet = formulaire.locator('[name="subject"]')
    await sujet.selectOption({ index: 1 })
    await formulaire.locator('[name="message"]').fill('Message de recette fictif, sans aucune donnée de santé.')
    const envoi = page.waitForResponse((r) => r.url().includes('/contact') && r.request().method() === 'POST')
    await formulaire.getByRole('button', { name: /Envoyer/ }).click()
    const reponse = await envoi
    expect(reponse.status()).toBe(201)
    await expect(page.locator('.contact-success[role="status"]')).toBeVisible()
    await expect(page.locator('.contact-success')).toContainText(/\S/)
  })
})
