import { CONTACT_LIMITS, CONTACT_SUBJECTS } from '../../services/api/content.js'

/** Champs visibles du formulaire, dans l'ordre d'affichage (ordre du résumé d'erreurs). */
export const CONTACT_FIELDS = ['fullName', 'email', 'organization', 'subject', 'message']

export const EMPTY_CONTACT = { fullName: '', email: '', organization: '', subject: 'general', message: '' }

// Caractères de contrôle refusés par l'API (le message garde retours à la ligne et tabulations).
// oxlint-disable-next-line no-control-regex
const SINGLE_LINE = /^[^\u0000-\u001f\u007f]*$/
// oxlint-disable-next-line no-control-regex
const MULTI_LINE = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function lengthError(value, { min = 1, max }) {
  if (value.length === 0) return 'required'
  if (value.length < min) return 'tooShort'
  if (value.length > max) return 'tooLong'
  return null
}

/**
 * Validation dans le navigateur, avec les mêmes règles que l'API (confort
 * seulement : l'API revalide tout). Renvoie { champ: code d'erreur } ; un
 * objet vide signifie que le formulaire peut partir. Les textes sont rognés
 * comme le fait l'API.
 */
export function validateContact(values) {
  const v = trimContact(values)
  const errors = {}
  const set = (field, code) => {
    if (code) errors[field] = code
  }
  set('fullName', lengthError(v.fullName, CONTACT_LIMITS.fullName) ?? (SINGLE_LINE.test(v.fullName) ? null : 'invalid'))
  set('email', v.email.length === 0 ? 'required' : v.email.length > CONTACT_LIMITS.email.max || !EMAIL.test(v.email) ? 'email' : null)
  set(
    'organization',
    lengthError(v.organization, CONTACT_LIMITS.organization) ?? (SINGLE_LINE.test(v.organization) ? null : 'invalid'),
  )
  set('subject', CONTACT_SUBJECTS.includes(v.subject) ? null : 'required')
  set('message', lengthError(v.message, CONTACT_LIMITS.message) ?? (MULTI_LINE.test(v.message) ? null : 'invalid'))
  return errors
}

export function trimContact(values) {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim(),
    organization: values.organization.trim(),
    subject: values.subject,
    message: values.message.trim(),
  }
}

/**
 * Objet présélectionné depuis l'URL (?objet=partenariat, lien « Devenir
 * partenaire »). Toute autre valeur est ignorée.
 */
const SUBJECT_ALIASES = {
  question: 'general',
  partenariat: 'partnership',
  assistance: 'technical-assistance',
  autre: 'other',
}

export function subjectFromQuery(value) {
  return SUBJECT_ALIASES[value] ?? 'general'
}
