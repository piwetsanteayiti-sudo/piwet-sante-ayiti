#!/usr/bin/env node
/**
 * Contrôle des traductions de l'interface (src/i18n/locales/<langue>/common.json).
 * Référence : le français, seule langue complète aujourd'hui.
 *
 *   node scripts/i18n-check.mjs                     rapport en console
 *   node scripts/i18n-check.mjs --markdown <fichier> + tableau à remplir
 *
 * Signale les traductions MANQUANTES (avertissement, jamais inventées) et
 * échoue (code 1) sur les ERREURS : clé inconnue du français, texte vide,
 * variables {{…}} différentes du français.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const LOCALES = ['ht', 'fr', 'es', 'en']
const REFERENCE = 'fr'
const NAMES = { ht: 'Kreyòl (HT)', fr: 'Français (FR)', es: 'Español (ES)', en: 'English (EN)' }
const localesDir = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'src', 'i18n', 'locales')

function flatten(object, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object') flatten(value, path, out)
    else out[path] = value
  }
  return out
}

// Contenus éditoriaux en base (hors fichiers JSON) : liste tenue à jour à
// chaque module qui ajoute des contenus traduisibles.
const EDITORIAL_SECTION = [
  '## Contenus éditoriaux en base de données (module M1)',
  '',
  'Ces textes sont servis par l’API dans la langue demandée, avec repli sur le français (marqué `lang="fr"` sur la page). La migration `0002_institution.sql` ne contient que le **français** : toutes les versions HT, ES et EN sont **à fournir**, puis à saisir par l’administration (`PUT /admin/…/translations/:locale`, écrans en M7). Le traducteur ne peut pas modifier la version française de référence.',
  '',
  '| Table | Élément | Champs à traduire | Statut actuel | HT / ES / EN |',
  '|---|---|---|---|---|',
  '| `page_translations` | `accueil` (hero) | titre, résumé | publié | **à fournir** |',
  '| `page_translations` | `a-propos` (introduction) | titre, résumé | publié | **à fournir** |',
  '| `page_translations` | `histoire`, `mission`, `vision` | titre, texte | publié | **à fournir** |',
  '| `page_translations` | `nature`, `gouvernance` (introduction) | titre, texte | brouillon (texte à valider) | **à fournir** après validation FR |',
  '| `value_translations` | 7 valeurs (§ 2.5) | libellé (description vide) | publié | **à fournir** |',
  '| `governance_translations` | 4 organes (§ 2.7) | nom, rôle | brouillon (à valider) | **à fournir** après validation FR |',
  '| `founder_translations` | profil du fondateur (§ 6.2) | fonction, formation, présentation courte, biographie | brouillon (à valider) | **à fournir** après validation FR |',
  '',
  'Les champs SEO (`seo_title` ≤ 70, `seo_description` ≤ 160 caractères) sont vides dans toutes les langues, y compris le français.',
  '',
  '## Contenus éditoriaux en base de données (module M2)',
  '',
  'Migration `0003_expertise_services.sql` : noms et descriptions de référence du cahier (§ 7.1, § 7.2), en **français** seulement et publiés. Saisie des autres langues par `PUT /admin/expertise/:id/translations/:locale` et `PUT /admin/services/:id/translations/:locale` (écrans en M7).',
  '',
  '| Table | Élément | Champs à traduire | Statut actuel | HT / ES / EN |',
  '|---|---|---|---|---|',
  '| `expertise_translations` | 9 domaines d’expertise (§ 7.1) | nom, description courte | publié | **à fournir** |',
  '| `service_translations` | 8 services institutionnels (§ 7.2) | titre, description courte | publié | **à fournir** |',
  '| `expertise_translations`, `service_translations` | fiches détaillées des 17 éléments | description détaillée (texte riche) | vide | **à fournir en FR d’abord**, puis HT / ES / EN |',
  '| — | introduction de la page Services | texte d’interface `services.lead` à créer | absent | **à fournir en FR d’abord** |',
  '',
  'Les slugs (`sante-publique`, `conseil-et-consultation-technique`…) sont communs aux quatre langues et ne se traduisent pas.',
  '',
]

const variables = (text) => [...String(text).matchAll(/{{\s*([\w.]+)\s*}}/g)].map((m) => m[1]).sort()

const catalogs = Object.fromEntries(
  LOCALES.map((locale) => [
    locale,
    flatten(JSON.parse(readFileSync(join(localesDir, locale, 'common.json'), 'utf8'))),
  ]),
)
const reference = catalogs[REFERENCE]
const referenceKeys = Object.keys(reference).sort()

const errors = []
const missing = {}
for (const locale of LOCALES) {
  const catalog = catalogs[locale]
  for (const [key, value] of Object.entries(catalog)) {
    if (!(key in reference)) errors.push(`${locale} : clé inconnue du français « ${key} »`)
    else if (typeof value !== 'string' || value.trim() === '') errors.push(`${locale} : texte vide pour « ${key} »`)
    else if (variables(value).join() !== variables(reference[key]).join()) {
      errors.push(`${locale} : variables différentes du français pour « ${key} »`)
    }
  }
  missing[locale] = referenceKeys.filter((key) => !(key in catalog))
}

console.log(`Traductions de l'interface — référence ${NAMES[REFERENCE]}, ${referenceKeys.length} textes\n`)
for (const locale of LOCALES.filter((l) => l !== REFERENCE)) {
  const done = referenceKeys.length - missing[locale].length
  console.log(`${NAMES[locale].padEnd(14)} ${String(done).padStart(3)}/${referenceKeys.length} traduits, ${missing[locale].length} manquants (affichés en français)`)
}
if (errors.length) {
  console.error(`\n${errors.length} erreur(s) :\n- ${errors.join('\n- ')}`)
}

const markdownIndex = process.argv.indexOf('--markdown')
if (markdownIndex !== -1) {
  const target = resolve(process.argv[markdownIndex + 1])
  const cell = (locale, key) =>
    key in catalogs[locale] ? catalogs[locale][key].replaceAll('|', '\\|') : '**à fournir**'
  const lines = [
    '# Traductions de l’interface à fournir',
    '',
    '> Fichier généré par `npm run i18n:report` (frontend) à partir de `frontend/src/i18n/locales/`. Ne pas modifier à la main : remplir les fichiers JSON, puis régénérer.',
    '',
    `Référence : français (${referenceKeys.length} textes). Les cellules **à fournir** sont affichées en français sur le site, en attendant la traduction validée par l’institution (cahier § 22, « Traductions »). Aucune traduction n’est inventée par l’équipe de développement.`,
    '',
    '| Langue | Traduits | À fournir |',
    '|---|---|---|',
    ...LOCALES.filter((l) => l !== REFERENCE).map(
      (l) => `| ${NAMES[l]} | ${referenceKeys.length - missing[l].length} | ${missing[l].length} |`,
    ),
    '',
    '## Textes',
    '',
    '| Clé | Français (source) | Kreyòl (HT) | Español (ES) | English (EN) |',
    '|---|---|---|---|---|',
    ...referenceKeys.map(
      (key) => `| \`${key}\` | ${cell('fr', key)} | ${cell('ht', key)} | ${cell('es', key)} | ${cell('en', key)} |`,
    ),
    '',
    '## Libellés du menu en base de données',
    '',
    'Le menu public est aussi stocké dans `navigation_translations` (migration `0001_socle.sql`) : les textes `nav.home` à `nav.founder` ci-dessus doivent y être saisis dans les mêmes langues (administration M7 ou migration de données). Seuls les libellés FR et quatre libellés HT (Rechèch, Piblikasyon, Patenarya, Kontakte Nou) y figurent aujourd’hui.',
    '',
    ...EDITORIAL_SECTION,
  ]
  writeFileSync(target, lines.join('\n'), 'utf8')
  console.log(`\nTableau écrit : ${target}`)
}

process.exit(errors.length ? 1 : 0)
