import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { describeMediaError, uploadAdminMedia } from '../../../services/api/admin.js'
import { SaveFeedback } from '../content/TranslationEditor.jsx'
import { acceptFor, ALT_TEXT_MAX, checkFile, formatBytes } from './media-logic.js'

/**
 * Dépôt d'un fichier (Éditeur, Administrateur). Contrôle de confort avant
 * envoi (type, extension, taille) ; l'API revalide et vérifie la signature.
 * kind : limite le choix aux images ou aux PDF (sélecteur d'un éditeur).
 */
export function MediaUploadForm({ kind = null, onUploaded }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const formRef = useRef(null)
  const [file, setFile] = useState(null)
  const [altText, setAltText] = useState('')
  const [fileError, setFileError] = useState(null)
  const [state, setState] = useState({ status: 'idle' })
  const showAlt = kind !== 'pdf' && (!file || file.type !== 'application/pdf')

  const choose = (event) => {
    const chosen = event.target.files?.[0] ?? null
    setFile(chosen)
    setFileError(chosen ? checkFile(chosen, kind) : null)
    setState({ status: 'idle' })
  }

  const submit = async (event) => {
    event.preventDefault()
    // Dans un portail, l'événement React remonterait au formulaire de l'éditeur.
    event.stopPropagation()
    const error = checkFile(file, kind)
    setFileError(error)
    if (error) return setState({ status: 'invalid' })
    setState({ status: 'saving' })
    try {
      const media = await uploadAdminMedia(file, showAlt ? altText.trim() : '')
      formRef.current?.reset()
      setFile(null)
      setAltText('')
      setState({ status: 'uploaded' })
      onUploaded?.(media)
    } catch (err) {
      setState({ status: 'error', ...describeMediaError(err) })
    }
  }

  const fileHint = t(kind === 'pdf' ? 'media.hints.pdf' : kind === 'image' ? 'media.hints.image' : 'media.hints.any')

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="admin-media-upload">
      <div className="admin-field">
        <label htmlFor={`${id}-file`}>{t('media.file')}</label>
        <input
          id={`${id}-file`}
          type="file"
          accept={acceptFor(kind)}
          onChange={choose}
          aria-describedby={`${id}-file-hint${fileError ? ` ${id}-file-error` : ''}`}
          aria-invalid={fileError ? true : undefined}
        />
        <p id={`${id}-file-hint`} className="admin-field__hint">
          {fileHint}
          {file && !fileError && ` — ${file.name} (${formatBytes(file.size, i18n.language)})`}
        </p>
        {fileError && (
          <p id={`${id}-file-error`} className="admin-field__error">
            {t(`media.errors.${fileError}`)}
          </p>
        )}
      </div>
      {showAlt && (
        <div className="admin-field">
          <label htmlFor={`${id}-alt`}>{t('media.altText')}</label>
          <input
            id={`${id}-alt`}
            type="text"
            maxLength={ALT_TEXT_MAX}
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            aria-describedby={`${id}-alt-hint`}
          />
          <p id={`${id}-alt-hint`} className="admin-field__hint">
            {t('media.hints.altText', { max: ALT_TEXT_MAX })}
          </p>
        </div>
      )}
      <div>
        <button type="submit" className="button-cta" disabled={state.status === 'saving'}>
          {state.status === 'saving' ? t('media.uploading') : t('media.upload')}
        </button>
      </div>
      {state.status === 'uploaded' ? (
        <p className="admin-alert" role="status">
          {t('media.uploaded')}
        </p>
      ) : (
        <SaveFeedback state={state} />
      )}
    </form>
  )
}
