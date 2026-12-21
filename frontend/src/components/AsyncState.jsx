import { T } from '../i18n/T.jsx'
import './AsyncState.css'

/**
 * États communs d'un contenu chargé depuis l'API : chargement, erreur (avec
 * relance), vide, introuvable. Les messages sont annoncés aux lecteurs
 * d'écran (role status / alert).
 */
export function LoadingState({ labelKey = 'state.loading' }) {
  return (
    <div className="async-state async-state--loading" role="status" aria-live="polite">
      <span className="async-state__spinner" aria-hidden="true" />
      <T k={labelKey} />
    </div>
  )
}

export function ErrorState({ onRetry }) {
  return (
    <div className="async-state async-state--error" role="alert">
      <p>
        <T k="state.error" />
      </p>
      {onRetry && (
        <button type="button" className="button-secondary" onClick={onRetry}>
          <T k="state.retry" />
        </button>
      )}
    </div>
  )
}

export function EmptyState({ messageKey, children }) {
  return (
    <div className="async-state async-state--empty">
      <p>
        <T k={messageKey} />
      </p>
      {children}
    </div>
  )
}
