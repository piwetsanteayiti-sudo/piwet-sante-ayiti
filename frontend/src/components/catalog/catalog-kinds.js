import { fetchExpertise, fetchExpertiseList, fetchService, fetchServiceList } from '../../services/api/content.js'

/**
 * Les deux catalogues du module M2 (cahier § 7) : même présentation, textes
 * et sources de données propres. Clés i18n : nav.<navKey>, <i18n>.*.
 */
export const CATALOG_KINDS = {
  expertise: {
    navKey: 'expertise',
    detailNavKey: 'expertiseDetail',
    path: 'expertise',
    i18n: 'expertise',
    fetchList: fetchExpertiseList,
    fetchItem: fetchExpertise,
    // Maquette « Domaines d'expertise » : cartes numérotées et sous-titre.
    numbered: true,
    hasLead: true,
  },
  services: {
    navKey: 'services',
    detailNavKey: 'serviceDetail',
    path: 'services',
    i18n: 'services',
    fetchList: fetchServiceList,
    fetchItem: fetchService,
    numbered: false,
    // Aucun texte d'introduction dans les documents : à fournir (sous-étape 0).
    hasLead: false,
  },
}

/** Numéro sur deux chiffres (maquette Domaines : 01 à 09). */
export const cardNumber = (index) => String(index + 1).padStart(2, '0')
