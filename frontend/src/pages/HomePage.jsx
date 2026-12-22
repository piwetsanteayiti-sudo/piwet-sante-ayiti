import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isLocale, localizedPath } from '../config/site.js'
import {
  ExpertisePreview,
  HomeHero,
  NewsletterTeaser,
  PartnershipBanner,
  QuickAccess,
} from '../components/home/HomeSections.jsx'
import { RECENT_COUNT, RecentPublications } from '../components/publications/RecentPublications.jsx'
import { RECENT_NEWS_COUNT, RecentNews } from '../components/news/RecentNews.jsx'
import { FounderCard } from '../components/institution/FounderCard.jsx'
import { useApiResource } from '../hooks/useApiResource.js'
import { T } from '../i18n/T.jsx'
import { fetchExpertiseList, fetchFounder, fetchNewsList, fetchPage, fetchPublications } from '../services/api/content.js'

/**
 * Accueil (cahier § 5). Le hero vient de la page « accueil » de l'API ;
 * l'aperçu des domaines liste les domaines publiés (M2) ; les trois
 * dernières publications publiées (M3), ou un état vide ; les trois
 * dernières actualités (M4), section absente s'il n'y en a aucune ; le bloc
 * fondateur n'apparaît que si le profil est publié.
 */
export default function HomePage() {
  const { t } = useTranslation()
  const { lang } = useParams()
  const locale = isLocale(lang) ? lang : 'fr'

  const hero = useApiResource((signal) => fetchPage('accueil', locale, { signal }), [locale])
  const founder = useApiResource((signal) => fetchFounder(locale, { signal }), [locale])
  const domains = useApiResource((signal) => fetchExpertiseList(locale, { signal }), [locale], {
    isEmpty: (items) => items.length === 0,
  })
  const publications = useApiResource(
    (signal) => fetchPublications({ locale, limit: RECENT_COUNT }, { signal }),
    [locale],
    { isEmpty: (data) => data.items.length === 0 },
  )
  const news = useApiResource((signal) => fetchNewsList({ locale, limit: RECENT_NEWS_COUNT }, { signal }), [locale])

  return (
    <>
      <title>{`PIWÈT SANTE AYITI | ${t('home.hero.title')}`}</title>
      <meta name="description" content={hero.data?.seoDescription ?? t('home.hero.text')} />

      <HomeHero page={hero.status === 'success' ? hero.data : null} locale={locale} />
      <QuickAccess locale={locale} />
      <ExpertisePreview locale={locale} domains={domains} />
      <RecentPublications id="home-publications-title" locale={locale} resource={publications} />
      <RecentNews id="home-news-title" locale={locale} resource={news} tinted />
      <PartnershipBanner locale={locale} />

      {founder.status === 'success' && (
        <section className="section section--tinted" aria-labelledby="home-founder-title">
          <div className="container">
            <h2 id="home-founder-title" className="visually-hidden">
              <T k="founder.eyebrow" />
            </h2>
            <FounderCard
              founder={founder.data}
              pageLocale={locale}
              profileHref={localizedPath(locale, 'fondateur')}
              headingLevel={3}
            />
          </div>
        </section>
      )}

      <NewsletterTeaser />
    </>
  )
}
