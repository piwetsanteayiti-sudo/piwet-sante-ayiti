# Refonte UX/UI — Avant / après et contrôles (étape 6)

**Date** : 23/12/2026 · **Branche** : `feature/ux-ui-v2`.

**Comparaison** : `develop` au commit `a35eaa3` (avant) et la branche (après).

**Captures** : `avant/` et `apres/`, soit 16 pages à 5 largeurs (1440, 1024, 768, 390, 360 px), 80 images de chaque côté. Elles viennent de `frontend/scripts/recette-visuelle.mjs` et ont été prises sur la même démo locale (`npm run dev:demo`, données des migrations, sans jeu d'essai). Le suivi écart par écart est au § 11 du [rapport d'écarts](rapport-ecarts-etape0.md).

Les images ne sont **pas versionnées** : seuls les relevés `avant/releve.json` et `apres/releve.json` le sont. Pour les regénérer, lancer la démo (`npm run dev:demo`), puis `node scripts/recette-visuelle.mjs --out ../docs/04-design-ux-ui/recette-visuelle/<avant|apres>` depuis `frontend/`. L'état « avant » se regénère à partir du commit `a35eaa3`.

## 1. Avant / après par page

| Page | Avant (1440 · 390) | Après (1440 · 390) | Changements |
|---|---|---|---|
| Accueil | [1440](avant/accueil--1440.png) · [390](avant/accueil--390.png) | [1440](apres/accueil--1440.png) · [390](apres/accueil--390.png) | Hero vert clair avec le symbole du logo, « Nos services » avec pictogrammes, domaines en cartes compactes à pavé vert, publications et carte partenariats côte à côte, infolettre dans le pied de page |
| Accueil (ht) | [1440](avant/accueil-ht--1440.png) · [390](avant/accueil-ht--390.png) | [1440](apres/accueil-ht--1440.png) · [390](apres/accueil-ht--390.png) | Mêmes changements ; signature traduite |
| À propos | [1440](avant/a-propos--1440.png) · [390](avant/a-propos--390.png) | [1440](apres/a-propos--1440.png) · [390](apres/a-propos--390.png) | Bandeau vert foncé |
| Domaines d'expertise | [1440](avant/expertise--1440.png) · [390](avant/expertise--390.png) | [1440](apres/expertise--1440.png) · [390](apres/expertise--390.png) | Bandeau ; Health Icons sur pavé vert ; bouton rose « En savoir plus › » |
| Fiche domaine | [1440](avant/expertise-fiche--1440.png) · [390](avant/expertise-fiche--390.png) | [1440](apres/expertise-fiche--1440.png) · [390](apres/expertise-fiche--390.png) | Icône sur pavé vert |
| Services | [1440](avant/services--1440.png) · [390](avant/services--390.png) | [1440](apres/services--1440.png) · [390](apres/services--390.png) | Bandeau ; bouton rose « En savoir plus › » |
| Fiche service | [1440](avant/services-fiche--1440.png) · [390](avant/services-fiche--390.png) | [1440](apres/services-fiche--1440.png) · [390](apres/services-fiche--390.png) | En-tête et pied de page seulement |
| Recherche | [1440](avant/recherche--1440.png) · [390](avant/recherche--390.png) | [1440](apres/recherche--1440.png) · [390](apres/recherche--390.png) | Bandeau, bouton blanc vers les publications |
| Publications | [1440](avant/publications--1440.png) · [390](avant/publications--390.png) | [1440](apres/publications--1440.png) · [390](apres/publications--390.png) | Bandeau avec fil d'Ariane |
| Actualités | [1440](avant/actualites--1440.png) · [390](avant/actualites--390.png) | [1440](apres/actualites--1440.png) · [390](apres/actualites--390.png) | Bandeau |
| Partenariats | [1440](avant/partenariats--1440.png) · [390](avant/partenariats--390.png) | [1440](apres/partenariats--1440.png) · [390](apres/partenariats--390.png) | Bandeau ; deux colonnes : types en pavés, carte verte « Collaborons… » |
| Contact | [1440](avant/contact--1440.png) · [390](avant/contact--390.png) | [1440](apres/contact--1440.png) · [390](apres/contact--390.png) | Bandeau |
| Fondateur | [1440](avant/fondateur--1440.png) · [390](avant/fondateur--390.png) | [1440](apres/fondateur--1440.png) · [390](apres/fondateur--390.png) | En-tête et pied de page seulement |
| Recherche globale | [1440](avant/recherche-globale--1440.png) · [390](avant/recherche-globale--390.png) | [1440](apres/recherche-globale--1440.png) · [390](apres/recherche-globale--390.png) | Bandeau ; formulaire sous le bandeau |
| Infolettre (confirmation) | [1440](avant/infolettre-confirmation--1440.png) · [390](avant/infolettre-confirmation--390.png) | [1440](apres/infolettre-confirmation--1440.png) · [390](apres/infolettre-confirmation--390.png) | En-tête et pied de page seulement |
| Page introuvable | [1440](avant/page-introuvable--1440.png) · [390](avant/page-introuvable--390.png) | [1440](apres/page-introuvable--1440.png) · [390](apres/page-introuvable--390.png) | En-tête et pied de page seulement |

Sur toutes les pages, l'en-tête passe à deux bandes avec un menu regroupé et sur une ligne, et le pied de page à quatre blocs avec le plan du site. Les polices Poppins et Inter sont hébergées avec le site.

## 2. Ressources externes

- **Relevé des captures** (`apres/releve.json`) : 80 captures, **aucune requête vers un domaine tiers**, **aucune erreur de console**.
- **Code** : aucune adresse de CDN (polices, scripts, styles) dans `frontend/src`. Les polices viennent de `@fontsource` et sont servies par le site.

## 3. Accessibilité — axe-core 4.14 (WCAG 2.0, 2.1, 2.2 A et AA)

- **Périmètre** : 19 pages (dont `/ht`, `/es`, `/en/contact`) à 1440 et 390 px, plus 3 états :
  - sous-menu ouvert à 1440 px ;
  - menu mobile ouvert à 390 px ;
  - formulaire de contact en erreur.
- **Résultat** : 42 analyses, **0 violation**.
- **Contrastes « à vérifier »** : 9. Aucun n'est un défaut :
  - 7 sont des textes recouverts par le menu ou le sous-menu ouvert ;
  - 2 sont la flèche décorative (`aria-hidden`) du bouton « Devenir partenaire ».

## 4. Clavier

Le test parcourt 80 tabulations depuis le haut de `/fr/expertise`, à 1440 et 390 px.

- **Ordre** : lien d'évitement, logo, langues, recherche, « Nous contacter », menu, fil d'Ariane, contenu, puis pied de page.
- **Focus visible** sur chaque élément :
  - contour rose 3 px `#C8246E` sur fond clair ;
  - contour blanc 3 px sur fond vert (menu, bandeau, pied de page, cartes vertes).
- **Corrigé à cette étape** :
  - Les cartes cliquables (domaines, services, publications) n'avaient qu'un changement de bordure. Elles ont maintenant le contour rose 3 px sur toute la carte (`:has(a:focus-visible)`).
- **Sous-menu (1440 px)** :
  - Entrée ouvre le sous-menu (`aria-expanded="true"`) ;
  - Tab entre dans le sous-menu ;
  - Échap le referme et rend le focus au bouton.
- **Menu mobile (390 px)** :
  - Entrée ouvre le menu ;
  - Tab entre dans le menu ;
  - Échap le referme.
  - **Corrigé à cette étape** : le focus revient maintenant sur le bouton du menu (test ajouté dans `Header.test.jsx`).

## 5. Lecteur d'écran (navigation et pied de page)

Je n'ai pas utilisé de vrai lecteur d'écran (NVDA ou VoiceOver). J'ai relu l'arbre d'accessibilité calculé par Chrome, c'est-à-dire ce que ces lecteurs annoncent.

- **En-tête** (repère `banner`) :
  - « Aller au contenu principal » ;
  - logo « PIWÈT SANTE AYITI, accueil » ;
  - navigation « Choisir la langue » ;
  - repère `search` avec un champ nommé ;
  - navigation « Navigation principale ». Les groupes sont des boutons avec leur état « déplié », et les sous-menus des listes de liens.
- **Bandeau** : région nommée par le H1, qui est le seul de la page, et fil d'Ariane.
  - **Corrigé à cette étape** : le séparateur « › » n'est plus lu (`content: '›' / ''`).
- **Pied de page** (repère `contentinfo`) :
  - 4 régions titrées (institution, « Liens utiles », « Nos coordonnées », « Restez informé(e) ») ;
  - liens `mailto:` et `tel:` précédés de « E-mail : » et « Téléphone : » ;
  - formulaire d'infolettre avec un champ et une case nommés ;
  - « Plan du site » et navigation « Choisir la langue ».
- **Remarque (mineure, non corrigée)** : deux navigations portent le même nom, « Choisir la langue » (en-tête et pied de page).

## 6. Lighthouse 12.8 (avant / après)

**Méthode** :
- deux builds de production, servis localement sans compression ;
- médiane de 3 passages par mesure ;
- mobile : simulation par défaut (4G lente, processeur ralenti 4×) ;
- ordinateur : préréglage `desktop`.

| Page | Profil | Performance | Accessibilité | Bonnes pratiques | SEO | LCP | CLS |
|---|---|---|---|---|---|---|---|
| `/fr/` | mobile | 66 → 65 | 100 → 100 | 96 → 96 | 100 → 100 | 5,45 → 5,58 s | 0 → 0 |
| `/fr/expertise/` | mobile | 67 → 63 | 100 → 100 | 96 → 96 | 100 → 100 | 5,27 → 6,05 s | 0 → 0 |
| `/fr/publications/` | mobile | 67 → 64 | 100 → 100 | 96 → 96 | 100 → 100 | 5,41 → 5,87 s | 0 → 0 |
| `/fr/partenariats/` | mobile | 68 → 64 | 100 → 100 | 96 → 96 | 100 → 100 | 5,27 → 5,98 s | 0 → 0 |
| `/fr/contact/` | mobile | 68 → 67 | 100 → 100 | 96 → 96 | 100 → 100 | 5,17 → 5,33 s | 0 → 0 |
| `/fr/` | ordinateur | 93 → 94 | 100 → 100 | 96 → 96 | 100 → 100 | 1,30 → 1,30 s | 0 → 0,005 |
| `/fr/expertise/` | ordinateur | 94 → 92 | 100 → 100 | 96 → 96 | 100 → 100 | 1,21 → 1,28 s | 0,006 → 0,059 |
| `/fr/publications/` | ordinateur | 94 → 90 | 100 → 100 | 96 → 96 | 100 → 100 | 1,23 → 1,43 s | 0,017 → 0,055 |
| `/fr/partenariats/` | ordinateur | 88 → 86 | 100 → 100 | 96 → 96 | 100 → 100 | 1,20 → 1,40 s | 0,164 → 0,143 |
| `/fr/contact/` | ordinateur | 96 → 92 | 100 → 100 | 96 → 96 | 100 → 100 | 1,11 → 1,38 s | 0 → 0,043 |

**Lecture**
- **Accessibilité, bonnes pratiques et SEO** : aucune régression.
- **Performance** : **recul de 1 à 4 points**, sauf `/fr/` sur ordinateur (+1). Le LCP s'allonge de 0 à 0,8 s.
  - **Cause principale** : les polices du Guide UI (écart T1, Bloquant), absentes avant. Le LCP est un texte. Il est redessiné quand la police de repli est remplacée (`font-display: swap`).
  - S'y ajoute la CSS plus riche de l'en-tête et du pied de page (+14 Ko non compressés).
  - La mesure est faite sans compression. Sur l'hébergement réel, gzip ou brotli réduiront la part de la CSS.
- **Mesures prises** :
  - Inter 600 n'est plus chargée (décision du 23/12/2026) : le semi-gras d'Inter s'affiche en 700. Le site télécharge 3 polices WOFF2 (Inter 400 et 700, Poppins 700), soit environ 56 Ko. Le gain n'est pas mesurable à cette échelle (même écart qu'avec Inter 600).
  - L'image du symbole du hero est en `loading="lazy"`. Elle n'est plus téléchargée sous 768 px, où elle est masquée.
  - Le préchargement des deux polices critiques a été essayé puis abandonné : il n'améliorait pas la mesure et la dégradait sur `/fr/contact/`.
- **CLS** : le seuil « bon » est de 0,1. Toutes les valeurs restent sous ce seuil, sauf `/fr/partenariats/` sur ordinateur, qui s'améliore (0,164 → 0,143) mais reste au-dessus. Ce décalage existait déjà avant la refonte : la liste arrive après le premier affichage.
- **Antérieur et commun aux deux versions** : `errors-in-console`, causé par `/favicon.ico` absent (404).

## 7. Vérifications du code

| Contrôle | Résultat |
|---|---|
| `npm run lint` (frontend) | 0 alerte |
| `npm test` (frontend) | 54 fichiers, 427 tests réussis |
| `npm run build` (frontend) | Réussi ; `sitemap.xml` : 44 pages |
| `npm audit --audit-level=high` (frontend) | 0 vulnérabilité |
| `npm run i18n:check` | 280/280 clés dans chaque langue |
| Backend | Non modifié par la refonte |
| Supabase | Une migration, `0014_menu_regroupe.sql` (données du menu, sans nouvelle table) : appliquée, rejouée sans effet ; `99_verifications.sql` renvoie 0 ligne (étape 2) |
| `dangerouslySetInnerHTML` | Seulement dans `RichText.jsx` (DOMPurify), inchangé |
| Icônes SVG | Rendues sous forme de tracés React ; test de sécurité des fichiers (`domain-icons.test.js`) |
