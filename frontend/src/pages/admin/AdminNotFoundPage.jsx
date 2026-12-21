import { Link } from 'react-router'

export default function AdminNotFoundPage() {
  return (
    <>
      <h1>Page introuvable</h1>
      <p>
        <Link to="/admin">Retour au tableau de bord</Link>
      </p>
    </>
  )
}
