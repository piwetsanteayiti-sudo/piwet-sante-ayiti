/**
 * Icônes des domaines d'expertise (refonte UX/UI, étape 4) : Health Icons,
 * CC0, style plein, nettoyées par SVGO (scripts/svgo-icones.config.mjs) ;
 * licence et correspondances : docs/04-design-ux-ui/identite-visuelle/LICENCES-ICONES.md.
 *
 * Fichiers : src/assets/icons/domaines/<clé>.svg, la clé étant celle de
 * expertise_domains.icon (liste fermée, migration 0003) ; default.svg sert
 * pour toute clé inconnue.
 *
 * Aucun HTML injecté (règle 5) : seuls les tracés (`d`, `fill-rule`) sont lus
 * et rendus comme éléments React ; tout autre contenu est ignoré.
 */
const FILES = import.meta.glob('../../assets/icons/domaines/*.svg', { query: '?raw', import: 'default', eager: true })

export const DEFAULT_DOMAIN_ICON = 'default'

/** Caractères admis dans un tracé SVG : commandes, nombres, séparateurs. */
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/

export function parseIcon(svg) {
  const viewBox = /\sviewBox="([\d.\s-]+)"/.exec(svg)?.[1] ?? '0 0 48 48'
  const paths = [...svg.matchAll(/<path\s([^>]*?)\/?>/g)]
    .map(([, attributes]) => ({
      d: /(?:^|\s)d="([^"]*)"/.exec(attributes)?.[1] ?? '',
      fillRule: /fill-rule="(evenodd|nonzero)"/.exec(attributes)?.[1],
    }))
    .filter((path) => path.d && PATH_DATA.test(path.d))
  return { viewBox, paths }
}

export const DOMAIN_ICONS = Object.fromEntries(
  Object.entries(FILES).map(([file, svg]) => [file.split('/').pop().replace(/\.svg$/, ''), parseIcon(svg)]),
)

export function isDomainIcon(key) {
  return key !== DEFAULT_DOMAIN_ICON && Object.hasOwn(DOMAIN_ICONS, key)
}
