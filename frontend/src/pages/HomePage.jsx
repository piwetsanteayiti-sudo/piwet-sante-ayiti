import { useOutletContext, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isLocale } from '../config/site.js'
import {
  ExpertisePreview,
  HomeHero,
  NewsletterTeaser,
  PartnershipBanner,
  QuickAccess,
} from '../components/home/HomeSections.jsx'
import { RECENT_COUNT, RecentPublications } from '../components/publications/RecentPublications.jsx'
import { RECENT_NEWS_COUNT, RecentNews } from '../components/news/RecentNews.jsx'
import { useApiResource } from '../hooks/useApiResource.js'
import { fetchExpertiseList, fetchNewsList, fetchPage, fetchPublications } from '../services/api/content.js'
import { PageMeta } from '../components/seo/PageMeta.jsx'
import { buildData, clientBuildData, routeLocale } from '../services/api/prerender.js'

/** Données de l'accueil au build (HTML pré-rendu, M9). */
export async function loader({ params }) {
  const locale = routeLocale(params)
  if (!locale) return {}
  const [hero, domains, publications, news] = await Promise.all([
    buildData(() => fetchPage('accueil', locale)),
    buildData(() => fetchExpertiseList(locale)),
    buildData(() => fetchPublications({ locale, limit: RECENT_COUNT })),
    buildData(() => fetchNewsList({ locale, limit: RECENT_NEWS_COUNT })),
  ])
  return { hero: hero.data, domains: domains.data, publications: publications.data, news: news.data }
}

export const clientLoader = clientBuildData

/**
 * Accueil (cahier § 5). Le hero vient de la page « accueil » de l'API ;
 * l'aperçu des domaines liste les domaines publiés (M2) ; les trois
 * dernières publications publiées (M3), ou un état vide ; les trois
 * dernières actualités (M4), section absente s'il n'y en a aucune. Le profil
 * du fondateur n'est présenté que sur sa page dédiée (/fondateur), accessible
 * par le menu et le pied de page (décision du 22/12/2026).
 */
export default function HomePage({ loaderData }) {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'
  const { settings } = useOutletContext() ?? {}

  const built = loaderData ?? {}
  const hero = useApiResource((signal) => fetchPage('accueil', locale, { signal }), [locale], { initial: built.hero })
  const domains = useApiResource((signal) => fetchExpertiseList(locale, { signal }), [locale], {
    isEmpty: (items) => items.length === 0,
    initial: built.domains,
  })
  const publications = useApiResource(
    (signal) => fetchPublications({ locale, limit: RECENT_COUNT }, { signal }),
    [locale],
    { isEmpty: (data) => data.items.length === 0, initial: built.publications },
  )
  const news = useApiResource((signal) => fetchNewsList({ locale, limit: RECENT_NEWS_COUNT }, { signal }), [locale], {
    initial: built.news,
  })

  return (
    <>
      <PageMeta
        documentTitle={`PIWÈT SANTE AYITI | ${t('home.hero.title')}`}
        description={hero.data?.seoDescription ?? hero.data?.summary ?? t('home.hero.text')}
      />

      <HomeHero page={hero.status === 'success' ? hero.data : null} locale={locale} />
      <QuickAccess locale={locale} />
      <ExpertisePreview locale={locale} domains={domains} />
      <RecentPublications id="home-publications-title" locale={locale} resource={publications} />
      <RecentNews id="home-news-title" locale={locale} resource={news} tinted />
      <PartnershipBanner locale={locale} />

      <NewsletterTeaser enabled={settings?.newsletterEnabled === true} locale={locale} />
    </>
  )
}
