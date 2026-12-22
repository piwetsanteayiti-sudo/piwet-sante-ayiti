import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RICH_TEXT_TOOLS, applyToSelection, linkTransform } from './rich-text-tools.js'

/**
 * Zone de saisie du texte riche avec barre d'outils (balises permises par
 * l'API). Le texte est du HTML simple ; l'aperçu passe par RichText
 * (DOMPurify) et l'API l'assainit à l'enregistrement (sanitize-html).
 */
export function RichTextEditor({ id, value, onChange, disabled, describedBy, invalid, maxLength }) {
  const { t } = useTranslation()
  const ref = useRef(null)
  const linkId = useId()
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkError, setLinkError] = useState(false)

  const apply = (transform) => {
    const area = ref.current
    if (!area || disabled) return
    const result = applyToSelection(value, area.selectionStart, area.selectionEnd, transform)
    onChange(result.value)
    requestAnimationFrame(() => {
      area.focus()
      area.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  const insertLink = () => {
    const transform = linkTransform(linkUrl)
    if (!transform) {
      setLinkError(true)
      return
    }
    apply(transform)
    setLinkOpen(false)
    setLinkUrl('')
    setLinkError(false)
  }

  return (
    <div className="admin-rich">
      {!disabled && (
        <div className="admin-rich__toolbar" role="toolbar" aria-label={t('editor.toolbar')} aria-controls={id}>
          {RICH_TEXT_TOOLS.map((tool) => (
            <button key={tool.key} type="button" onClick={() => apply(tool.apply)}>
              {t(`editor.tools.${tool.key}`)}
            </button>
          ))}
          <button type="button" aria-expanded={linkOpen} onClick={() => setLinkOpen((open) => !open)}>
            {t('editor.tools.link')}
          </button>
        </div>
      )}
      {linkOpen && (
        <div className="admin-rich__link">
          <label htmlFor={linkId}>{t('editor.linkUrl')}</label>
          <input
            id={linkId}
            type="url"
            inputMode="url"
            placeholder="https://"
            maxLength={500}
            value={linkUrl}
            aria-invalid={linkError || undefined}
            onChange={(e) => {
              setLinkUrl(e.target.value)
              setLinkError(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                insertLink()
              }
            }}
          />
          <button type="button" onClick={insertLink}>
            {t('editor.insertLink')}
          </button>
          {linkError && (
            <p className="admin-field__error" role="alert">
              {t('validation.https')}
            </p>
          )}
        </div>
      )}
      <textarea
        ref={ref}
        id={id}
        className="admin-rich__area"
        rows={14}
        value={value}
        disabled={disabled}
        maxLength={maxLength}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
        spellCheck
      />
    </div>
  )
}
