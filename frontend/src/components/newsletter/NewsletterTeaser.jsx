import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { NewsletterForm } from './NewsletterForm.jsx'

/**
 * Bloc « Restez informé(e) » du pied de page (maquette p. 9, WF-01). Le
 * formulaire n'est actif que si l'infolettre est activée (paramètres du site,
 * M8). Sinon, le même champ et le même bouton sont affichés désactivés, avec
 * la mention « bientôt disponible » : l'aspect reste celui de la maquette,
 * mais aucun formulaire n'existe et aucune adresse ne peut être saisie.
 */
export function NewsletterTeaser({ enabled = false, locale, headingId }) {
  const { t } = useTranslation()
  const soonId = useId()
  return (
    <section className="footer-newsletter" aria-labelledby={headingId}>
      <h2 id={headingId}>
        <T k="newsletter.title" />
      </h2>
      <p className="footer-newsletter__text">
        <T k="newsletter.text" />
      </p>
      {enabled ? (
        <NewsletterForm locale={locale} />
      ) : (
        <>
          <div className="newsletter-form__row newsletter-form__row--disabled">
            <input
              type="email"
              aria-label={t('newsletter.emailLabel')}
              aria-describedby={soonId}
              placeholder={t('newsletter.emailLabel')}
              disabled
            />
            <button type="button" className="newsletter-form__submit" aria-describedby={soonId} disabled>
              <T k="newsletter.submit" />
            </button>
          </div>
          <p id={soonId} className="footer-newsletter__soon">
            <T k="newsletter.soon" />
          </p>
        </>
      )}
    </section>
  )
}
