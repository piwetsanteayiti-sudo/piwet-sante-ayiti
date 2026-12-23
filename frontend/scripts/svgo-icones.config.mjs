/**
 * Configuration SVGO des icônes des domaines (refonte UX/UI, étape 4).
 * Voir docs/04-design-ux-ui/identite-visuelle/LICENCES-ICONES.md.
 *
 * SVGO n'est pas une dépendance du projet (sa chaîne css-select / domutils
 * remonte une vulnérabilité élevée à npm audit) : il est lancé ponctuellement,
 * hors du dépôt, par exemple :
 *   npx svgo@4.1.0 --config frontend/scripts/svgo-icones.config.mjs \
 *     -f <dossier des SVG sources renommés> -o frontend/src/assets/icons/domaines
 * Le test src/components/catalog/domain-icons.test.js vérifie ensuite que les
 * fichiers du dépôt ne contiennent que des éléments et attributs sûrs.
 */

const FORBIDDEN_ELEMENTS = new Set(['script', 'foreignObject', 'a', 'image', 'use', 'style', 'iframe', 'animate', 'set'])

/** Nettoyage de sécurité : éléments actifs, gestionnaires d'événements, liens, couleurs fixes. */
const securityCleanup = {
  name: 'nettoyageSecurite',
  fn: () => ({
    element: {
      enter: (node, parent) => {
        if (FORBIDDEN_ELEMENTS.has(node.name)) {
          parent.children = parent.children.filter((child) => child !== node)
          return
        }
        for (const attr of Object.keys(node.attributes)) {
          const value = node.attributes[attr]
          if (/^on/i.test(attr) || /href$/i.test(attr) || /^(class|style|id|data-.*)$/i.test(attr)) {
            delete node.attributes[attr]
          } else if ((attr === 'fill' || attr === 'stroke') && !['none', 'currentColor'].includes(value)) {
            node.attributes[attr] = 'currentColor'
          } else if (/url\(/i.test(value)) {
            delete node.attributes[attr]
          }
        }
      },
    },
  }),
}

export default {
  multipass: true,
  plugins: [
    'preset-default',
    'removeDimensions',
    'removeXlink',
    securityCleanup,
  ],
}
