/**
 * Icônes des valeurs institutionnelles (clés de institution_values.icon).
 * Dessins simples en SVG intégré : aucun fichier ni URL venant de l'API.
 * Décoratives : le libellé de la valeur est toujours affiché à côté.
 */
const PATHS = {
  // Balance : équité
  equity: 'M12 3v18M5 21h14M4 7h16M7 7l-3 7a3 3 0 0 0 6 0L7 7Zm10 0-3 7a3 3 0 0 0 6 0l-3-7Z',
  // Mains / personnes : engagement social
  community:
    'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3 3-5 6-5s6 2 6 5m-1-4.6c.9-.3 2-.4 3-.4 3 0 6 2 6 5',
  // Œil ouvert : transparence
  transparency: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  // Bouclier coché : éthique
  ethics: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Zm-3.5 9 2.5 2.5 4.5-5',
  // Ampoule : innovation
  innovation: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z',
  // Étoile / médaille : qualité
  quality: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z',
  // Main ouverte et cœur : droits humains
  rights: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
}

export function ValueIcon({ name }) {
  const d = PATHS[name] ?? PATHS.quality
  return (
    <svg
      className="value-icon"
      viewBox="0 0 24 24"
      width="40"
      height="40"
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
