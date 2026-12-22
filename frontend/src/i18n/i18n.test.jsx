import { execFileSync } from 'node:child_process'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import i18n from './index.js'
import { T } from './T.jsx'

function renderT(locale, k) {
  return render(
    <I18nextProvider i18n={i18n.cloneInstance({ lng: locale })}>
      <p data-testid="texte">
        <T k={k} />
      </p>
    </I18nextProvider>,
  )
}

describe('T (signalement des traductions manquantes)', () => {
  it('affiche la traduction de la langue de la page, sans marquage', () => {
    renderT('ht', 'nav.contact')
    const p = screen.getByTestId('texte')
    expect(p.textContent).toBe('Kontakte Nou')
    expect(p.querySelector('[lang]')).toBeNull()
  })

  it('se replie sur le français et le marque lang="fr"', () => {
    // Texte présent seulement dans le catalogue français (ex. texte ajouté
    // avant sa traduction).
    i18n.addResource('fr', 'common', 'testRepli.seulementFr', 'Texte seulement en français')
    renderT('en', 'testRepli.seulementFr')
    const span = screen.getByText('Texte seulement en français')
    expect(span.tagName).toBe('SPAN')
    expect(span.getAttribute('lang')).toBe('fr')
  })

  it('ne marque rien sur une page en français', () => {
    renderT('fr', 'nav.home')
    expect(screen.getByTestId('texte').querySelector('[lang]')).toBeNull()
  })
})

describe('fichiers de traduction', () => {
  it('ne contiennent aucune erreur (npm run i18n:check)', () => {
    // Lève une exception si le script se termine avec le code 1.
    const output = execFileSync(process.execPath, ['scripts/i18n-check.mjs'], { encoding: 'utf8' })
    expect(output).toContain('référence Français (FR)')
  })
})
