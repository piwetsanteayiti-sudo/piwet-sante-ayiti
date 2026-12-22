import { DATE_PATTERN, DOI_PATTERN, ROUTE_PATTERN, SLUG_PATTERN } from './resources.js'

/**
 * Champs des formulaires de contenus : conversion API ↔ formulaire et
 * contrôle de confort (mêmes règles que les DTO ; l'API revalide).
 */

const HTTPS_PATTERN = /^https:\/\/[^\s/?#]+\.[^\s]+$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Champs facultatifs que l'API accepte à null (effacement). */
const NULLABLE_BASE = new Set(['doi', 'license', 'profileUrl', 'route', 'parentId', 'coverId', 'pdfId'])

function splitList(field, raw) {
  const parts = String(raw ?? '').split(field.lines ? /\r?\n/ : ',')
  return parts.map((part) => part.trim()).filter(Boolean)
}

/** Valeur de l'API → valeur du formulaire (chaînes, booléens). */
export function toFormValue(field, value) {
  if (field.type === 'bool') return value !== false
  if (field.type === 'list') return Array.isArray(value) ? value.join(field.lines ? '\n' : ', ') : ''
  if (value === null || value === undefined) return ''
  return String(value)
}

/** Valeur du formulaire → valeur envoyée à l'API (null : effacer). */
export function toApiValue(field, raw) {
  switch (field.type) {
    case 'bool':
      return raw === true
    case 'int':
      return String(raw).trim() === '' ? undefined : Number(raw)
    case 'list':
      return splitList(field, raw)
    default: {
      const text = field.type === 'rich' || field.type === 'textarea' ? String(raw ?? '') : String(raw ?? '').trim()
      return text.trim() === '' ? null : text
    }
  }
}

/** Clé d'erreur i18n (validation.*) ou null. */
export function fieldError(field, raw) {
  if (field.type === 'bool') return null
  if (field.type === 'list') {
    const items = splitList(field, raw)
    if (field.maxItems && items.length > field.maxItems) return 'tooManyItems'
    if (field.itemMax && items.some((item) => item.length > field.itemMax)) return 'itemTooLong'
    return null
  }
  const text = String(raw ?? '')
  const value = field.type === 'rich' || field.type === 'textarea' ? text : text.trim()
  if (value.trim() === '') return field.required ? 'required' : null
  if (field.max && value.length > field.max && field.type !== 'int') return 'tooLong'
  switch (field.type) {
    case 'slug':
      return SLUG_PATTERN.test(value) ? null : 'slug'
    case 'route':
      return ROUTE_PATTERN.test(value) ? null : 'route'
    case 'doi':
      return DOI_PATTERN.test(value) ? null : 'doi'
    case 'https':
      return HTTPS_PATTERN.test(value) ? null : 'https'
    case 'date':
      return DATE_PATTERN.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? null : 'date'
    case 'parent':
      return UUID_PATTERN.test(value) ? null : 'required'
    case 'media':
      return UUID_PATTERN.test(value) ? null : 'media'
    case 'int': {
      const n = Number(value)
      if (!Number.isInteger(n)) return 'integer'
      return n < field.min || n > field.max ? 'range' : null
    }
    case 'select':
      return field.options.includes(value) ? null : 'required'
    default:
      return null
  }
}

/** Erreurs d'un formulaire : { champ: clé } (objet vide si tout va bien). */
export function formErrors(fields, form) {
  const errors = {}
  for (const field of fields) {
    const error = fieldError(field, form[field.name])
    if (error) errors[field.name] = error
  }
  return errors
}

export function initialForm(fields, source) {
  return Object.fromEntries(fields.map((field) => [field.name, toFormValue(field, source?.[field.name])]))
}

/**
 * Corps de création ou de modification des champs non traduits.
 * Création : champs remplis seulement. Modification : champs changés
 * seulement, jamais un champ `createOnly` ; un champ facultatif vidé est
 * envoyé à null s'il est effaçable, sinon omis.
 */
export function basePayload(fields, form, original) {
  const body = {}
  for (const field of fields) {
    if (original && field.createOnly) continue
    const value = toApiValue(field, form[field.name])
    if (original) {
      const before = toApiValue(field, toFormValue(field, original[field.name]))
      if (JSON.stringify(before) === JSON.stringify(value)) continue
    }
    if (value === undefined) continue
    if (value === null && (!original || !NULLABLE_BASE.has(field.name))) continue
    body[field.name] = value
  }
  return body
}

/** Corps d'une traduction : tous les champs ; facultatif vide → null. */
export function translationPayload(fields, form) {
  return Object.fromEntries(fields.map((field) => [field.name, toApiValue(field, form[field.name])]))
}
