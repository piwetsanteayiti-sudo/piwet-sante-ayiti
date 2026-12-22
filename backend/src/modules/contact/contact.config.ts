/** Objets du formulaire (liste fermée, CHECK de 0007 ; maquette « Objet »). */
export const CONTACT_SUBJECTS = ['general', 'partnership', 'technical-assistance', 'other'] as const;
export type ContactSubject = (typeof CONTACT_SUBJECTS)[number];

/** États de traitement d'un message (§ 9.3, matrice note 12). */
export const CONTACT_STATUSES = ['new', 'in_progress', 'handled', 'archived'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

/** Bornes du formulaire (§ 9.3), identiques aux CHECK de 0007. */
export const CONTACT_LIMITS = {
  fullName: [2, 150],
  email: 254,
  organization: [2, 200],
  message: [20, 3000],
  internalNotes: 2000,
} as const;

/** Débit de POST /contact : 5 envois par minute et par adresse IP (politique-securite.md § 9, M10). */
export const CONTACT_THROTTLE = { limit: 5, ttl: 60_000 } as const;

/** Table des messages (schéma private, Confidentiel). */
export const CONTACT_SCHEMA = 'private';
export const CONTACT_TABLE = 'contact_messages';
