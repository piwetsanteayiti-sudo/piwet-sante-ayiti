# Licences des icônes

Ce fichier recense les icônes de tiers intégrées au site, leur licence et leur origine exacte. Il a été rédigé le 22/12/2026 (refonte UX/UI, étape 4).

## Icônes des domaines d'expertise

| Élément | Valeur |
|---|---|
| Bibliothèque | Health Icons (Resolve to Save Lives) — <https://healthicons.org> |
| Version | paquet npm `healthicons` 3.1.0, dossier `public/icons/svg/filled` |
| Style | plein (*filled*), grille 48 × 48 |
| Licence | **CC0 1.0** (domaine public) : usage, modification et redistribution libres, sans attribution obligatoire. La mention ci-dessus est conservée par bonne pratique. |
| Emplacement dans le dépôt | `frontend/src/assets/icons/domaines/<clé>.svg` |

### Correspondance des fichiers

La clé est la valeur de `expertise_domains.icon`. C'est une liste fermée, fixée par la contrainte `check` de la migration `0003_expertise_services.sql`. Les clés n'ont pas changé : ni le seed ni les données en base ne sont modifiés.

| Clé (fichier) | Domaine | Fichier d'origine (`filled/…`) |
|---|---|---|
| `public-health.svg` | Santé publique | `people/people.svg` |
| `health-policy.svg` | Politique sanitaire | `places/ministry-of_health.svg` |
| `health-economics.svg` | Économie de la santé | `graphs/chart-line.svg` |
| `quality-management.svg` | Gestion de la qualité | `symbols/award-ribbon.svg` |
| `medical-audit.svg` | Audit médical | `symbols/i-documents_accepted.svg` |
| `health-services.svg` | Services de santé | `places/hospital.svg` |
| `health-communication.svg` | Communication sanitaire | `objects/megaphone.svg` |
| `digital-health.svg` | Santé numérique | `symbols/telemedicine.svg` |
| `scientific-research.svg` | Recherche scientifique | `devices/test-tubes.svg` |
| `default.svg` | Icône par défaut (clé inconnue) | `symbols/health.svg` |

### Nettoyage

Les fichiers ont été optimisés et nettoyés avec SVGO 4.1.0. La configuration se trouve dans `frontend/scripts/svgo-icones.config.mjs` :

- elle retire `script`, `foreignObject`, `a`, `image`, `use`, `style`, `iframe`, `animate` et `set` ;
- elle retire les attributs `on*`, `href`, `class`, `style`, `id` et `data-*`, ainsi que toute valeur `url(` ;
- elle remplace toute couleur par `currentColor`.

SVGO n'est pas une dépendance du projet : sa chaîne `css-select` / `domutils` fait remonter une vulnérabilité élevée à `npm audit`. On le lance ponctuellement, depuis la racine du dépôt :

```bash
npx svgo@4.1.0 --config frontend/scripts/svgo-icones.config.mjs \
  -f <dossier des SVG sources renommés par clé> -o frontend/src/assets/icons/domaines
```

Le test `frontend/src/components/catalog/domain-icons.test.js` vérifie, à chaque `npm test` :

- que les fichiers du dépôt ne contiennent que des éléments `svg` et `path` et les attributs `xmlns`, `viewBox`, `fill`, `fill-rule`, `clip-rule` et `d` ;
- que les couleurs valent `none` ou `currentColor` ;
- qu'il existe exactement une icône par clé de la migration, plus `default.svg`.

### Rendu

Le composant `CatalogIcon` ne lit dans ces fichiers que les tracés (`d`, `fill-rule`), ce que fait `frontend/src/components/catalog/domain-icons.js`. Il les rend comme éléments React : aucun `dangerouslySetInnerHTML` et aucun SVG venant de l'API (règle de sécurité 5). Les icônes sont décoratives (`aria-hidden="true"`), car le libellé du domaine est toujours affiché.

L'administration ne permet pas de téléverser d'icône. Elle propose une liste de choix limitée aux clés ci-dessus, avec un aperçu. Les téléversements SVG restent refusés.

## Autres icônes

Les icônes des services, des types de partenaires, des axes de collaboration et des valeurs, ainsi que les pictogrammes de l'interface (recherche, menu, courriel, téléphone, réseaux sociaux), sont des tracés dessinés pour le projet et intégrés au code. Elles ne relèvent d'aucune licence tierce.
