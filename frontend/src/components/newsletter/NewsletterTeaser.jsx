import { T } from '../../i18n/T.jsx'
import { NewsletterForm } from './NewsletterForm.jsx'

/**
 * Bloc « Restez informé(e) » du pied de page (maquette, WF-01 ; décision du
 * 22/12/2026, refonte UX/UI étape 3). Le formulaire n'apparaît que si
 * l'infolettre est activée (paramètres du site, M8) ; sinon, aucun champ et
 * aucun e-mail collecté : une simple mention « bientôt disponible ».
 */
export function NewsletterTeaser({ enabled = false, locale, headingId }) {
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
        <p className="footer-newsletter__soon">
          <T k="newsletter.soon" />
        </p>
      )}
    </section>
  )
}
