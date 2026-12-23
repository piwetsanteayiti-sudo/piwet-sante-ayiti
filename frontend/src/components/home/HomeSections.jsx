import { Link } from 'react-router'
import symbol280 from '../../assets/piwet-sante-ayiti-symbole-280.webp'
import symbol560 from '../../assets/piwet-sante-ayiti-symbole-560.webp'
import { localizedPath } from '../../config/site.js'
import { T } from '../../i18n/T.jsx'
import { EmptyState, ErrorState, LoadingState } from '../AsyncState.jsx'
import { CatalogCard } from '../catalog/CatalogCard.jsx'
import { CatalogIcon } from '../catalog/CatalogIcon.jsx'
import '../catalog/catalog.css'
import { contentLang } from '../institution/content-lang.js'
import '../institution/institution.css'
import './home.css'

/**
 * Hero (§ 5.1, § 5.2). Textes de la page « accueil » de l'API quand elle a
 * répondu ; sinon (HTML pré-rendu, API indisponible) les mêmes textes de
 * référence depuis les traductions de l'interface.
 * Maquette PDF (refonte UX/UI, étape 5) : fond vert clair, deux colonnes,
 * symbole du logo officiel (recadré, décoratif) dans un disque blanc ;
 * loading="lazy" : l'image, masquée sous 768 px, n'y est pas téléchargée.
 */
export function HomeHero({ page, locale }) {
  const lang = contentLang(page, locale)
  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="container home-hero__inner">
        <div className="home-hero__content">
          <p className="home-hero__eyebrow" lang="ht">
            Fòmasyon · Rechèch
          </p>
          <h1 id="home-hero-title" lang={lang}>
            {page?.title ?? <T k="home.hero.title" />}
          </h1>
          <p className="home-hero__text" lang={lang}>
            {page?.summary ?? <T k="home.hero.text" />}
          </p>
          <div className="home-hero__actions">
            <Link to={localizedPath(locale, 'services')} className="button-primary">
              <T k="home.hero.ctaServices" />
              <span aria-hidden="true">›</span>
            </Link>
            <Link to={localizedPath(locale, 'publications')} className="button-outline-pink">
              <T k="home.hero.ctaPublications" />
            </Link>
          </div>
        </div>
        <div className="home-hero__art">
          <img
            src={symbol280}
            srcSet={`${symbol280} 280w, ${symbol560} 560w`}
            sizes="(max-width: 1023px) 220px, 280px"
            width="280"
            height="280"
            alt=""
            decoding="async"
            loading="lazy"
          />
        </div>
      </div>
    </section>
  )
}

/**
 * Accès rapides (§ 5.1) : quatre cartes vers les pages de destination ;
 * conseil, recherche et formation mènent à la fiche du service correspondant
 * (M2 ; la page « Recherche » est fusionnée dans les publications).
 * Maquette : titre « Nos services » visible, pictogramme rose sur rose clair
 * (icônes linéaires du catalogue, décoratives).
 */
const QUICK_ACCESS = [
  { key: 'consulting', path: 'services/conseil-et-consultation-technique', icon: 'consulting' },
  { key: 'research', path: 'services/recherche-et-etudes-scientifiques', icon: 'research-studies' },
  { key: 'training', path: 'services/formation-et-renforcement-des-capacites', icon: 'training' },
  { key: 'partnerships', path: 'partenariats', icon: 'public-institutions' },
]

export function QuickAccess({ locale }) {
  return (
    <section className="section" aria-labelledby="quick-access-title">
      <div className="container">
        <h2 id="quick-access-title">
          <T k="nav.services" />
        </h2>
        <ul className="card-grid card-grid--4">
          {QUICK_ACCESS.map(({ key, path, icon }) => (
            <li key={key} className="card card--link quick-card">
              <span className="quick-card__icon">
                <CatalogIcon name={icon} size={24} />
              </span>
              <div>
                <h3>
                  <Link to={localizedPath(locale, path)}>
                    <T k={`home.quickAccess.${key}.title`} />
                  </Link>
                </h3>
                <p>
                  <T k={`home.quickAccess.${key}.text`} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/**
 * Aperçu des domaines d'expertise (§ 5.1, M2) : les domaines publiés, nom et
 * description courte du § 7.1, en grille compacte ; `domains` est le
 * résultat de useApiResource (chargement, erreur, vide, succès).
 */
export function ExpertisePreview({ locale, domains }) {
  return (
    <section className="section" aria-labelledby="home-expertise-title">
      <div className="container">
        <div className="section__header">
          <h2 id="home-expertise-title">
            <T k="home.expertise.title" />
          </h2>
          <Link to={localizedPath(locale, 'expertise')} className="link-arrow">
            <T k="home.expertise.link" />
          </Link>
        </div>
        <p className="section__lead">
          <T k="home.expertise.lead" />
        </p>
        {domains.status === 'loading' && <LoadingState />}
        {domains.status === 'error' && <ErrorState onRetry={domains.retry} />}
        {(domains.status === 'empty' || domains.status === 'not-found') && (
          <EmptyState messageKey="home.expertise.empty" />
        )}
        {domains.status === 'success' && (
          <ul className="card-grid card-grid--3 catalog-grid">
            {domains.data.map((entry) => (
              <CatalogCard
                key={entry.slug}
                entry={entry}
                href={localizedPath(locale, `expertise/${entry.slug}`)}
                pageLocale={locale}
                headingLevel={3}
                compact
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/**
 * Carte partenariats (§ 5.1) : texte de la maquette et CTA. Maquette PDF :
 * carte verte à côté des publications récentes (RecentPublications, `aside`).
 */
export function PartnershipBanner({ locale }) {
  return (
    <section className="partnership-banner" aria-labelledby="home-partnership-title">
      <h2 id="home-partnership-title">
        <T k="home.partnership.title" />
      </h2>
      <p>
        <T k="home.partnership.text" />
      </p>
      <Link to={localizedPath(locale, 'partenariats')} className="button-light">
        <T k="home.partnership.cta" />
      </Link>
    </section>
  )
}
