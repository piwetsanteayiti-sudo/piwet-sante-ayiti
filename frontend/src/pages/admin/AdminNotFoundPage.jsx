import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

export default function AdminNotFoundPage() {
  const { t } = useTranslation()
  return (
    <>
      <h1>{t('notFound.title')}</h1>
      <p>
        <Link to="/admin">{t('notFound.back')}</Link>
      </p>
    </>
  )
}
