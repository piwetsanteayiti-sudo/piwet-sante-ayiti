import { DEFAULT_DOMAIN_ICON, DOMAIN_ICONS } from './domain-icons.js'

/**
 * Icônes du catalogue, décoratives (aria-hidden ; le libellé est toujours
 * affiché) :
 *   - domaines d'expertise (expertise_domains.icon, migration 0003) : Health
 *     Icons pleines (domain-icons.js, refonte UX/UI étape 4) ; une clé
 *     inconnue reçoit l'icône par défaut ;
 *   - services (services.icon), types de partenaires et axes de collaboration
 *     (0007 ; l'axe « assistance technique » reprend l'icône du service du
 *     même nom) : dessins linéaires intégrés, même style que les valeurs (M1).
 * Aucun fichier, URL ni SVG venant de l'API (règle 5).
 */
const PATHS = {
  // Services
  consulting: 'M3 5h11v7H7l-4 3V5Zm7 10v1h7l4 3v-9h-4',
  'research-studies': 'M5 3h9l4 4v6M5 3v18h7M8 9h6m-6 4h3m6 1a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm2.2 5.2L21 21',
  training: 'M2 9l10-5 10 5-10 5L2 9Zm4 2v5c0 1.5 3 3 6 3s6-1.5 6-3v-5m4-2v6',
  'technical-assistance':
    'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z',
  'program-evaluation':
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  'strategic-planning': 'M4 4h6v6H4V4Zm10 10h6v6h-6v-6ZM10 7h4a3 3 0 0 1 3 3v4',
  'quality-audit': 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm4.5 10.5L20 20M7.5 10l2 2 3.5-3.5',
  'health-innovation':
    'M9 18h6m-5 3h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Zm0 4v5m-2.5-2.5h5',
  // Types de partenaires (M5)
  'public-institutions': 'M3 21h18M4 18h16M12 3 4 7v3h16V7l-8-4ZM6 10v8m4-8v8m4-8v8m4-8v8',
  'international-organizations':
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z',
  universities: 'M2 9l10-5 10 5-10 5L2 9Zm4 2v5c0 1.5 3 3 6 3s6-1.5 6-3v-5m-6 3v7',
  hospitals: 'M5 21V5h14v16M3 21h18M12 8v6m-3-3h6M10 21v-3h4v3',
  'community-organizations':
    'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3 2.7-5 6-5s6 2 6 5m0-5.5c.6-.3 1.3-.5 2-.5 3.3 0 6 2 6 5',
  'private-sector': 'M3 8h18v12H3V8Zm6 0V5h6v3M3 13h18',
  // Axes de collaboration (M5)
  research: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm4.5 10.5L20 20M7 10h6m-3-3v6',
  'capacity-building': 'M4 20h16M6 20v-4h3v4m2 0v-8h3v8m2 0V8h3v12M5 11l5-5 3 3 5-5',
  'program-implementation': 'M10 5h10M10 12h10M10 19h10M4 5l1.5 1.5L8 4M4 12l1.5 1.5L8 11M4 19l1.5 1.5L8 18',
}

function FilledIcon({ icon, size }) {
  return (
    <svg
      className="catalog-icon catalog-icon--filled"
      viewBox={icon.viewBox}
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {icon.paths.map((path, index) => (
        <path key={index} d={path.d} fill="currentColor" fillRule={path.fillRule} clipRule={path.fillRule} />
      ))}
    </svg>
  )
}

/**
 * `tile` : icône pleine blanche sur pavé vert (maquette, cartes et fiches des
 * domaines) ; sans effet sur les icônes linéaires.
 */
export function CatalogIcon({ name, size = 40, tile = false }) {
  const d = Object.hasOwn(PATHS, name) ? PATHS[name] : null
  if (!d) {
    const key = Object.hasOwn(DOMAIN_ICONS, name) ? name : DEFAULT_DOMAIN_ICON
    const icon = <FilledIcon icon={DOMAIN_ICONS[key]} size={size} />
    return tile ? <span className="catalog-icon-tile">{icon}</span> : icon
  }
  return (
    <svg
      className="catalog-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  )
}
