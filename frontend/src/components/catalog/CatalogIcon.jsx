/**
 * Icônes des domaines d'expertise et des services (clés de
 * expertise_domains.icon et services.icon, listes fermées de la migration
 * 0003), des types de partenaires et des axes de collaboration (0007 ; l'axe
 * « assistance technique » reprend l'icône du service du même nom). Même style linéaire que les icônes des valeurs (M1) : icône
 * homogène (§ 7.3). Dessins intégrés : aucun fichier, URL ni SVG venant de
 * l'API (règle 5). Décoratives : le libellé est toujours affiché.
 */
const PATHS = {
  // Domaines d'expertise
  'public-health': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5v8m-4-4h8',
  'health-policy': 'M7 3h7l4 4v14H7V3Zm7 0v4h4M10 12h5m-5 4h5',
  'health-economics': 'M4 20h16M7 20v-5m5 5V10m5 10v-8M5 10l5-4 4 3 5-4',
  'quality-management': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9 3 3 5-6',
  'medical-audit': 'M9 3h6v3H9V3ZM7 4.5H5V21h14V4.5h-2M9 14l2 2 4-4',
  'health-services': 'M4 21V8l8-4 8 4v13M3 21h18M12 9v5m-2.5-2.5h5M10 21v-3h4v3',
  'health-communication': 'M4 5h16v11H9l-5 4V5Zm4 5h8m-8 3h5',
  'digital-health': 'M3 4h18v12H3V4Zm5 16h8m-4-4v4M6 10h3l1.5-2 2 4 1.5-2H18',
  'scientific-research': 'M9 3h6m-5 0v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3m-6.5 12h9',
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

export function CatalogIcon({ name, size = 40 }) {
  const d = PATHS[name] ?? PATHS['public-health']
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
