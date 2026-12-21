import { Link, Outlet } from 'react-router'
import { useAdminSession } from '../features/admin/useAdminSession.js'
import '../features/admin/admin.css'

/**
 * Gabarit de l'espace /admin (§ 13.2), en français (équipe interne).
 * Garde de navigation : confort uniquement. La sécurité réelle est côté API
 * (guard JWT global, rôle relu en base) : aucune donnée n'est servie sans
 * jeton valide, quoi que fasse le navigateur.
 */
export default function AdminLayout() {
  const session = useAdminSession()

  return (
    <div className="admin-shell">
      <title>Administration | PIWÈT SANTE AYITI</title>
      <meta name="robots" content="noindex, nofollow" />
      <header className="admin-header">
        <div className="container admin-header-inner">
          <strong>PIWÈT SANTE AYITI — Administration</strong>
          <Link to="/">Voir le site</Link>
        </div>
      </header>
      <main id="contenu" className="container page">
        {session.status === 'authenticated' ? (
          <Outlet />
        ) : (
          <section aria-labelledby="admin-login-title" className="admin-login-required">
            <h1 id="admin-login-title">Connexion requise</h1>
            <p>
              La connexion à l’espace d’administration sera disponible avec le module
              Administration (M7).
            </p>
          </section>
        )}
      </main>
    </div>
  )
}
