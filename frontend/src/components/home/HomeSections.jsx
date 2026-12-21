import { Link } from 'react-router'
import { localizedPath } from '../../config/site.js'
import { T } from '../../i18n/T.jsx'
import { EmptyState, ErrorState, LoadingState } from '../AsyncState.jsx'
import { CatalogCard } from '../catalog/CatalogCard.jsx'
import '../catalog/catalog.css'
import { contentLang } from '../institution/content-lang.js'
import '../institution/institution.css'
import './home.css'

/**
 * Hero (§ 5.1, § 5.2). Textes de la page « accueil » de l'API quand elle a
 * répondu ; sinon (HTML pré-rendu, API indisponible) les mêmes textes de
 * référence depuis les traductions de l'interface.
 */
export function HomeHero({ page, locale }) {
  const lang = contentLang(page, locale)
  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="container home-hero__inner">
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
          <Link to={localizedPath(locale, 'services')} className="button-light">
            <T k="home.hero.ctaServices" />
          </Link>
          <Link to={localizedPath(locale, 'publications')} className="button-outline-light">
            <T k="home.hero.ctaPublications" />
          </Link>
        </div>
      </div>
    </section>
  )
}

/**
 * Accès rapides (§ 5.1) : quatre cartes vers les pages de destination ;
 * conseil et formation mènent à la fiche du service correspondant (M2).
 */
const QUICK_ACCESS = [
  { key: 'consulting', path: 'services/conseil-et-consultation-technique' },
  { key: 'research', path: 'recherche' },
  { key: 'training', path: 'services/formation-et-renforcement-des-capacites' },
  { key: 'partnerships', path: 'partenariats' },
]

export function QuickAccess({ locale }) {
  return (
    <section className="section" aria-labelledby="quick-access-title">
      <div className="container">
        <h2 id="quick-access-title" className="visually-hidden">
          <T k="home.quickAccess.title" />
        </h2>
        <ul className="card-grid card-grid--4">
          {QUICK_ACCESS.map(({ key, path }) => (
            <li key={key} className="card card--link quick-card">
              <h3>
                <Link to={localizedPath(locale, path)}>
                  <T k={`home.quickAccess.${key}.title`} />
                </Link>
              </h3>
              <p>
                <T k={`home.quickAccess.${key}.text`} />
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/**
 * Section alimentée par un module futur (publications : M3).
 * Aucune donnée fictive (§ 5.3) : état vide explicite en attendant.
 */
function UpcomingSection({ id, titleKey, emptyKey, linkKey, path, locale }) {
  return (
    <section className="section" aria-labelledby={id}>
      <div className="container">
        <div className="section__header">
          <h2 id={id}>
            <T k={titleKey} />
          </h2>
          <Link to={localizedPath(locale, path)} className="link-arrow">
            <T k={linkKey} />
          </Link>
        </div>
        <EmptyState messageKey={emptyKey} />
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
    <section className="section section--tinted" aria-labelledby="home-expertise-title">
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

export function RecentPublications({ locale }) {
  return (
    <UpcomingSection
      id="home-publications-title"
      titleKey="home.publications.title"
      emptyKey="home.publications.empty"
      linkKey="home.publications.link"
      path="publications"
      locale={locale}
    />
  )
}

/** Bandeau partenariats (§ 5.1) : texte de la maquette et CTA. */
export function PartnershipBanner({ locale }) {
  return (
    <section className="partnership-banner" aria-labelledby="home-partnership-title">
      <div className="container partnership-banner__inner">
        <div>
          <h2 id="home-partnership-title">
            <T k="home.partnership.title" />
          </h2>
          <p>
            <T k="home.partnership.text" />
          </p>
        </div>
        <Link to={localizedPath(locale, 'partenariats')} className="button-light">
          <T k="home.partnership.cta" />
        </Link>
      </div>
    </section>
  )
}

/**
 * Infolettre (§ 5.1, fonction « à valider », module M5) : aucun champ tant
 * que l'inscription n'existe pas ; aucun e-mail n'est collecté.
 */
export function NewsletterTeaser() {
  return (
    <section className="section newsletter-teaser" aria-labelledby="home-newsletter-title">
      <div className="container">
        <h2 id="home-newsletter-title">
          <T k="home.newsletter.title" />
        </h2>
        <p>
          <T k="home.newsletter.text" />
        </p>
        <p className="newsletter-teaser__soon">
          <T k="home.newsletter.soon" />
        </p>
      </div>
    </section>
  )
}
