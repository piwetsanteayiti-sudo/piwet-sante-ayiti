import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { CatalogIcon } from '../../../components/catalog/CatalogIcon.jsx'
import { MediaPicker } from '../media/MediaPicker.jsx'
import { RichTextEditor } from './RichTextEditor.jsx'

/**
 * Champ de formulaire d'un contenu, d'après son descripteur
 * (resources.js). parentOptions : [{ value, label }] pour le type parent.
 */
export function ContentField({ field, value, onChange, error, disabled, parentOptions = [] }) {
  const { t } = useTranslation()
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const label = t(`fields.${field.name}`)
  const hint = fieldHint(field, t)
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
  const common = {
    id,
    disabled,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': field.required || undefined,
  }

  let control
  switch (field.type) {
    case 'bool':
      return (
        <div className="admin-field admin-field--check">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} {...common} />
          <label htmlFor={id}>{label}</label>
        </div>
      )
    case 'select':
      control = (
        <span className="admin-select">
          <select value={value} onChange={(e) => onChange(e.target.value)} {...common}>
            <option value="">{t('editor.choose')}</option>
            {field.options.map((option) => (
              <option key={option} value={option}>
                {field.optionPrefix ? t(`${field.optionPrefix}.${option}`) : option}
              </option>
            ))}
          </select>
          {field.iconPreview && value && <CatalogIcon name={value} size={32} />}
        </span>
      )
      break
    case 'parent':
      control = (
        <select value={value} onChange={(e) => onChange(e.target.value)} {...common}>
          <option value="">{t('editor.noParent')}</option>
          {parentOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )
      break
    case 'media':
      control = (
        <MediaPicker
          labelledBy={`${id}-label`}
          kind={field.kind}
          value={value}
          onChange={onChange}
          disabled={disabled}
          describedBy={describedBy}
          invalid={Boolean(error)}
        />
      )
      break
    case 'rich':
      control = (
        <RichTextEditor
          id={id}
          value={value}
          onChange={onChange}
          disabled={disabled}
          describedBy={describedBy}
          invalid={Boolean(error)}
          maxLength={field.max}
        />
      )
      break
    case 'textarea':
    case 'list':
      control = (
        <textarea
          rows={field.type === 'list' ? 4 : 3}
          value={value}
          maxLength={field.max}
          onChange={(e) => onChange(e.target.value)}
          {...common}
        />
      )
      break
    default:
      control = (
        <input
          type={field.type === 'int' ? 'number' : field.type === 'date' ? 'date' : field.type === 'https' ? 'url' : 'text'}
          min={field.type === 'int' ? field.min : undefined}
          max={field.type === 'int' ? field.max : undefined}
          maxLength={field.type === 'int' || field.type === 'date' ? undefined : field.max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...common}
        />
      )
  }

  // Un sélecteur de média est un groupe (aperçu + boutons) : son libellé
  // nomme le groupe, les boutons gardent leur propre nom.
  const labelElement =
    field.type === 'media' ? (
      <span id={`${id}-label`} className="admin-field__label">
        {label}
      </span>
    ) : (
      <label htmlFor={id}>
        {label}
        {field.required && <span aria-hidden="true"> *</span>}
      </label>
    )

  return (
    <div className="admin-field">
      {labelElement}
      {control}
      {hint && (
        <p id={hintId} className="admin-field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="admin-field__error">
          {t(`validation.${error}`, { max: field.max, min: field.min, items: field.maxItems, itemMax: field.itemMax })}
        </p>
      )}
    </div>
  )
}

function fieldHint(field, t) {
  switch (field.type) {
    case 'slug':
      return t('hints.slug', { max: field.max })
    case 'route':
      return t('hints.route')
    case 'doi':
      return t('hints.doi')
    case 'https':
      return t('hints.https')
    case 'list':
      return t(field.lines ? 'hints.listLines' : 'hints.listComma', { items: field.maxItems })
    case 'rich':
      return t('hints.rich', { max: field.max })
    case 'int':
      return t('hints.range', { min: field.min, max: field.max })
    case 'media':
      return t(field.kind === 'pdf' ? 'media.hints.pdfField' : 'media.hints.imageField')
    default:
      return field.max ? t('hints.max', { max: field.max }) : null
  }
}
