import { index, layout, prefix, route } from '@react-router/dev/routes'

/**
 * Routes du § 13.4, préfixées par la langue (décision B1) :
 * /:lang, /:lang/a-propos, /:lang/expertise/:slug… La langue est validée
 * par PublicLayout (langue inconnue → 404).
 * /admin/* n'a pas de préfixe de langue et n'est pas pré-rendu.
 */
export default [
  index('pages/RootRedirect.jsx'),

  route(':lang', 'layouts/PublicLayout.jsx', [
    index('pages/HomePage.jsx'),
    route('a-propos', 'pages/AboutPage.jsx'),
    route('expertise', 'pages/ExpertisePage.jsx'),
    route('expertise/:slug', 'pages/ExpertiseDetailPage.jsx'),
    route('services', 'pages/ServicesPage.jsx'),
    route('services/:slug', 'pages/ServiceDetailPage.jsx'),
    route('recherche', 'pages/ResearchPage.jsx'),
    route('publications', 'pages/PublicationsPage.jsx'),
    route('publications/:slug', 'pages/PublicationDetailPage.jsx'),
    route('actualites', 'pages/NewsPage.jsx'),
    route('actualites/:slug', 'pages/NewsDetailPage.jsx'),
    route('partenariats', 'pages/PartnershipsPage.jsx'),
    route('contact', 'pages/ContactPage.jsx'),
    route('fondateur', 'pages/FounderPage.jsx'),
    route('*', 'pages/NotFoundPage.jsx', { id: 'public-not-found' }),
  ]),

  ...prefix('admin', [
    layout('layouts/AdminLayout.jsx', [
      index('pages/admin/AdminHomePage.jsx'),
      route('compte', 'pages/admin/AdminAccountPage.jsx'),
      route('*', 'pages/admin/AdminNotFoundPage.jsx'),
    ]),
  ]),
]
