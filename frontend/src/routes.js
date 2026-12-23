import { index, layout, prefix, route } from '@react-router/dev/routes'
import { CONTENT_RESOURCES } from './features/admin/content/resources.js'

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
    route('rechercher', 'pages/SearchPage.jsx'),
    route('plan-du-site', 'pages/SitemapPage.jsx'),
    route('infolettre/confirmation', 'pages/NewsletterConfirmPage.jsx'),
    route('infolettre/desabonnement', 'pages/NewsletterUnsubscribePage.jsx'),
    route('*', 'pages/NotFoundPage.jsx', { id: 'public-not-found' }),
  ]),

  ...prefix('admin', [
    layout('layouts/AdminLayout.jsx', [
      index('pages/admin/AdminHomePage.jsx'),
      route('compte', 'pages/admin/AdminAccountPage.jsx'),
      route('medias', 'pages/admin/MediaListPage.jsx'),
      route('medias/:id', 'pages/admin/MediaDetailPage.jsx'),
      route('traductions', 'pages/admin/TranslationsPage.jsx'),
      route('messages', 'pages/admin/MessagesListPage.jsx'),
      route('messages/:id', 'pages/admin/MessageDetailPage.jsx'),
      route('infolettre', 'pages/admin/NewsletterAdminPage.jsx'),
      route('utilisateurs', 'pages/admin/UsersListPage.jsx'),
      route('utilisateurs/:id', 'pages/admin/UserDetailPage.jsx'),
      route('journal', 'pages/admin/AuditLogPage.jsx'),
      route('parametres', 'pages/admin/SettingsPage.jsx'),
      // Contenus éditoriaux (M7, PR C1) : liste et éditeur par ressource ; l'id
      // de route désigne la ressource (useRouteResource).
      ...CONTENT_RESOURCES.flatMap((resource) =>
        resource.mode === 'single'
          ? [route(resource.path, 'pages/admin/ContentEditPage.jsx', { id: `admin-edit-${resource.key}` })]
          : [
              route(resource.path, 'pages/admin/ContentListPage.jsx', { id: `admin-list-${resource.key}` }),
              route(`${resource.path}/:id`, 'pages/admin/ContentEditPage.jsx', { id: `admin-edit-${resource.key}` }),
            ],
      ),
      route('*', 'pages/admin/AdminNotFoundPage.jsx'),
    ]),
  ]),
]
