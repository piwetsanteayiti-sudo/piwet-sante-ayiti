import { useLocation, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import defaultImage from '../../assets/piwet-sante-ayiti-partage.png'
import { isLocale } from '../../config/site.js'
import {
  OG_LOCALES,
  SITE_NAME,
  absoluteImageUrl,
  absoluteUrl,
  alternateOgLocales,
  documentTitle,
  isIsoDate,
  metaDescription,
} from './seo-meta.js'

/** Image de partage par défaut (logo, 1200 × 630). */
const DEFAULT_IMAGE = { src: defaultImage, width: 1200, height: 630 }

/**
 * Métadonnées d'une page publique (§ 18.4) : titre, description, Open Graph
 * et carte de partage, dans la langue de la page. React place ces balises
 * dans <head>, y compris dans le HTML pré-rendu. L'adresse canonique et les
 * liens hreflang sont posés par PublicLayout.
 *
 * title : titre de la page (sans le nom du site) ; description : texte brut ;
 * image : { src, alt } d'une couverture https (sinon l'image par défaut) ;
 * type : 'website', 'article' ou 'profile' ; publishedTime : date ISO d'un
 * article ; documentTitle : titre complet du document, au lieu de
 * « titre | PIWÈT SANTE AYITI » (accueil) ; noindex : page exclue de l'indexation.
 */
export function PageMeta({ title, documentTitle: fullTitleOverride, description, image, type = 'website', publishedTime, noindex = false }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const { pathname } = useLocation()
  const locale = isLocale(lang) ? lang : 'fr'

  const fullTitle = fullTitleOverride ? String(fullTitleOverride) : documentTitle(title)
  const published = isIsoDate(publishedTime) ? publishedTime : null
  const desc = metaDescription(description) || metaDescription(t('seo.defaultDescription'))
  const cover = absoluteImageUrl(image?.src)
  const shared = cover ? { url: cover, alt: image?.alt ?? '' } : { url: absoluteImageUrl(DEFAULT_IMAGE.src), alt: SITE_NAME }
  const url = absoluteUrl(pathname)

  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      {noindex && <meta name="robots" content="noindex, follow" />}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={title ? String(title) : SITE_NAME} />
      <meta property="og:description" content={desc} />
      <meta property="og:url" content={url} />
      <meta property="og:locale" content={OG_LOCALES[locale]} />
      {alternateOgLocales(locale).map((code) => (
        <meta key={code} property="og:locale:alternate" content={code} />
      ))}
      {shared.url && <meta property="og:image" content={shared.url} />}
      {shared.url && !cover && <meta property="og:image:width" content={String(DEFAULT_IMAGE.width)} />}
      {shared.url && !cover && <meta property="og:image:height" content={String(DEFAULT_IMAGE.height)} />}
      {shared.url && <meta property="og:image:alt" content={shared.alt} />}
      {type === 'article' && published && <meta property="article:published_time" content={published} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title ? String(title) : SITE_NAME} />
      <meta name="twitter:description" content={desc} />
      {shared.url && <meta name="twitter:image" content={shared.url} />}
    </>
  )
}
