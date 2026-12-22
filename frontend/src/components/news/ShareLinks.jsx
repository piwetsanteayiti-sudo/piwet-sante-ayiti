import { useTranslation } from 'react-i18next'
import { T } from '../../i18n/T.jsx'
import { shareLinks } from './news-format.js'

/**
 * « Partager » (cahier § 10.1) : liens vers les pages de partage des réseaux,
 * dans un nouvel onglet. Le nom accessible de chaque lien contient le nom du
 * réseau affiché (WCAG 2.5.3) et signale l'ouverture d'un onglet.
 */
export function ShareLinks({ pageUrl, title }) {
  const { t } = useTranslation()
  return (
    <section className="news-share" aria-labelledby="news-share-title">
      <h2 id="news-share-title" className="news-share__title">
        <T k="news.share.title" />
      </h2>
      <ul className="news-share__list">
        {shareLinks(pageUrl, title).map((link) => (
          <li key={link.network}>
            <a
              href={link.href}
              className={`news-share__link news-share__link--${link.network}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('news.share.label', { network: link.label })}
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
