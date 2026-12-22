import { useTranslation } from 'react-i18next'
import { mediaKind, safeMediaUrl } from './media-logic.js'

/**
 * Miniature d'un média : l'image si une URL sûre est disponible (publique,
 * ou signée de 5 minutes), sinon une vignette « PDF » ou « Image ».
 */
export function MediaThumb({ media, large = false }) {
  const { t } = useTranslation()
  const kind = mediaKind(media?.mimeType)
  const src = kind === 'image' ? safeMediaUrl(media?.previewUrl ?? media?.url) : null
  const className = `admin-media-thumb${large ? ' admin-media-thumb--large' : ''}`
  if (src) {
    return (
      <span className={className}>
        <img src={src} alt={media.altText ?? ''} loading="lazy" decoding="async" />
      </span>
    )
  }
  return (
    <span className={`${className} admin-media-thumb--placeholder`} aria-hidden="true">
      {kind === 'pdf' ? 'PDF' : t('media.kinds.image')}
    </span>
  )
}
