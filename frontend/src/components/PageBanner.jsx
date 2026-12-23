import { Breadcrumb } from './Breadcrumb.jsx'
import './PageBanner.css'

/**
 * Bandeau des pages intérieures (refonte UX/UI, étape 5 ; maquette PDF,
 * pages À propos, Domaines, Recherche et publications, Partenariats et
 * contact) : fond vert foncé, fil d'Ariane, H1 et chapeau en blanc, croix et
 * arc décoratifs à droite (aria-hidden, masqués sur mobile).
 *
 * titleLang / leadLang : langue réelle d'un contenu venu de l'API quand elle
 * diffère de la page (repli en français, § 5.3).
 */
export function PageBanner({ id, crumbs, title, titleLang, lead, leadLang, children }) {
  return (
    <section className="page-banner" aria-labelledby={id}>
      <div className="container page-banner__inner">
        <Breadcrumb items={crumbs} />
        <h1 id={id} lang={titleLang}>
          {title}
        </h1>
        {lead && (
          <p className="page-banner__lead" lang={leadLang}>
            {lead}
          </p>
        )}
        {children}
      </div>
      <svg className="page-banner__art" viewBox="28 0 280 260" aria-hidden="true" focusable="false">
        <path
          className="page-banner__cross"
          d="M128 40a16 16 0 0 1 16-16h40a16 16 0 0 1 16 16v52h52a16 16 0 0 1 16 16v40a16 16 0 0 1-16 16h-52v52a16 16 0 0 1-16 16h-40a16 16 0 0 1-16-16v-52H76a16 16 0 0 1-16-16v-40a16 16 0 0 1 16-16h52z"
        />
        <path className="page-banner__arc" d="M224 24A120 120 0 1 1 51 169" />
      </svg>
    </section>
  )
}
