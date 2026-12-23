# Refonte UX/UI — Étape 0 : rapport d'écarts (avant correction)

**Date** : 22/12/2026 · **Branche** : `feature/ux-ui-v2` (depuis `develop`, commit `a35eaa3`).

**Références**
- Maquette `maquettes/plateforme-web-toutes-pages.pdf`, avec les pages Accueil, À propos, Domaines, Recherche et publications, Partenariats et contact, et l'en-tête et le pied de page communs.
- Maquettes HTML (`accueil-desktop.html`, `accueil-mobile.html`, `recherche-publications-desktop.html`, `partenariats-contact-desktop.html`).
- `composants/guide-ui.pdf`.
- Wireframes `03-architecture-visuelle/wireframes/wireframes.pdf` (WF-01, WF-02).
- Cahier §§ 4, 5, 7, 18.

**Captures** : `avant/<page>--<largeur>.png`, soit 16 pages × 5 largeurs (1440, 1024, 768, 390, 360 px).
- Elles sont produites par `frontend/scripts/recette-visuelle.mjs` (Playwright et Chrome local), sur la démo locale (`npm run dev:demo`, données des migrations).
- Le relevé `avant/releve.json` ne compte **aucune requête vers un domaine externe** et **aucune erreur de console**, sur les 80 captures.

**Classement**
- **Bloquant** : identité visuelle (Guide UI) ou règle du cahier non respectée, ou défaut visible sur toutes les pages.
- **Important** : structure ou composant différent de la maquette sur une page.
- **Mineur** : finition (espacement, libellé, détail d'état).

Rien n'est corrigé à cette étape. Le suivi des corrections des étapes 1 à 6 est au § 11.

---

## 1. Écarts transversaux (toutes les pages)

| # | Zone | Maquette / Guide UI | Site actuel | Classe |
|---|---|---|---|---|
| T1 | Typographie | Poppins (H1 800, 52 / 32 px ; H2 700, 34 px ; H3 700, 16–18 px), Inter 400, 16 px, interligne 1,6, **hébergées localement** | **Aucune police web chargée** (mesure : `document.fonts` vide). Titres en Montserrat 700 si elle est installée sur le poste, sinon Poppins ou Segoe UI ; texte en police système. Le rendu dépend donc de l'appareil du visiteur. | **Bloquant** |
| T2 | Rose action | Boutons à texte blanc `#C8246E` | `#C2185B` (`--color-pink-strong`, mesuré sur « Nous contacter ») | **Bloquant** (identité) |
| T3 | Rose texte | Liens et libellés roses sur blanc `#A3195B` | Jeton absent ; les numéros 01–09 et les libellés roses utilisent `#C2185B` | Important |
| T4 | Jetons | Une seule source pour couleurs, typographie, espacements, rayons, ombres, points de rupture et focus | `tokens.css` partiel (pas d'ombres, de rayons multiples ni de focus). Valeurs codées en dur dans plusieurs CSS (`#4b5563`, `#6b7280`, `#fff3b0`, `#a3134c`…) | Important (étape 1) |
| T5 | Focus | Contour rose 3 px | Présent (`--color-focus`), mais en `#C2185B` | Mineur |
| T6 | Débordement | Aucun défilement horizontal | Aucun, de 360 à 1440 px (mesure `scrollWidth`) | Conforme |

## 2. En-tête (navigation)

| # | Maquette (PDF p. 1) / WF-01 / WF-02 | Site actuel | Classe |
|---|---|---|---|
| H1 | **Deux bandes** : la bande blanche contient le logo, la signature en italique vert « Pour un système de santé plus efficace, équitable et durable. », les réseaux sociaux, HT/FR/ES/EN (langue active en pastille rose), un champ de recherche avec bouton vert, et « Nous contacter » (rose, icône e-mail). La bande **verte** contient le menu principal en blanc. | Bande verte fine (langues seules) ; bande blanche avec le logo, le menu en vert, la **loupe seule** (le champ s'ouvre dans un panneau) et « Nous contacter ». Ni signature texte (incluse dans l'image du logo), ni réseaux. | **Bloquant** |
| H2 | Menu principal **sur une seule ligne** | **2 lignes** à 1024, 1280 et 1440 px (10 entrées) | **Bloquant** |
| H3 | Menu de la maquette : Accueil · À propos de nous · Domaines d'expertise · Nos services · Recherche et publications · Partenariats et contact · Actualités (7). WF-01 : 9 entrées (Recherche, Publications, Partenariats et Contact séparés). | 10 entrées : les 9 de WF-01, plus « Profil du fondateur ». Routes séparées conformes à la décision § 4.2. | Important (à arbitrer, voir § 9) |
| H4 | État actif : onglet sur fond rose (maquette) ; consigne : filet rose `#E83E8C` et `aria-current` | Filet rose sous le lien ; `aria-current` posé par `NavLink` | Mineur |
| H5 | Champ « Rechercher sur le site… » visible et large | Loupe ; champ dans un panneau. Dans la maquette PDF elle-même, le texte « Rechercher sur le site » se coupe mot par mot (défaut de la maquette, à ne pas reproduire). | Important |
| H6 | Sous-menus (▾ À propos, Domaines, Services dans WF-01) | Aucun sous-menu affiché (menu de l'API ou statique à un niveau) | Important |
| H7 | Mobile < 768 px (WF-02) : logo, loupe, hamburger ; accordéon avec rubriques, langues et CTA « Kontakte Nou » | Logo et hamburger seulement (**pas de loupe** dans la barre) ; bande verte des langues au-dessus ; le menu contient le champ de recherche et le CTA | Important |
| H8 | Tablette 768–1023 px : « menu compact » | Hamburger dès < 1024 px | Mineur (à confirmer) |
| H9 | À 1024 px, marges latérales du conteneur | Contenu collé aux bords (≈ 14 px), voir `accueil--1024.png` | Mineur |

## 3. Pied de page

| # | Maquette (PDF p. 2, 4, 9) / WF-01 | Site actuel | Classe |
|---|---|---|---|
| F1 | 4 blocs : **institution** (logo sur carte blanche arrondie, signature, description) · **Liens utiles** (2 colonnes) · **Contactez-nous** (icônes, e-mail, téléphones, cercles des réseaux) · **Restez informé(e)** (formulaire d'infolettre) | 4 blocs : institution (logo blanc) · Liens utiles · Contactez-nous · **Fondateur** (cahier § 4.4). **Conflit cahier / wireframe** : voir § 9. | **Bloquant** (décision à prendre) |
| F2 | Barre basse : © · Mentions légales · Politique de confidentialité · Plan du site · HT FR ES EN | © et langues ; **aucun lien légal** | Important |
| F3 | Pas de doublon | Lien « Contact » dans « Liens utiles » et titre « Contactez-nous » : à clarifier (consigne de l'étape 3) | Mineur |
| F4 | Liens utiles alignés | Libellés sur 2 lignes (« Domaines d'expertise ») à 1024–1440 px ; grille irrégulière | Mineur |
| F5 | E-mail et téléphones cliquables, avec icônes | ~~Texte simple, sans `mailto:` ni `tel:` dans le pied de page~~ **Constat erroné** : les liens `mailto:` et `tel:` existaient déjà dans le pied de page ; seules les icônes manquaient (voir § 11). | ~~Important~~ Mineur |
| F6 | Téléphones `+509 3384-6346` et `+509 912 915-1830` (maquette) | `+(509) 33 84 6346` et `+1 (912) 915 1830` (format confirmé le 21/12/2026). **La maquette attribue l'indicatif +509 au second numéro** : à valider (consigne de l'étape 3). | Important (signalé, non modifié) |
| F7 | Réseaux sociaux (5 icônes) | Aucun réseau affiché (aucune URL officielle en base) : comportement correct | Conforme |
| F8 | Signature créole sur toutes les langues | Signature en créole sur toutes les langues (`lang="ht"` hors créole) : à confirmer à l'étape 3 | — |

## 4. Accueil (`/:lang`)

| # | Maquette (PDF p. 1–2) / WF-01 | Site actuel | Classe |
|---|---|---|---|
| A1 | Hero : **fond vert clair**, surtitre rose « KONSILTASYON · RECHÈCH », H1 vert foncé, texte, bouton vert plein « Découvrir nos services › » et bouton contour rose « Consulter nos publications », **illustration du logo à droite** (2 colonnes) | Hero **vert foncé plein**, texte blanc, surtitre « FÒMASYON · RECHÈCH » (décision du 21/12/2026 : Fòmasyon), 2 boutons blancs, **aucune illustration** | **Bloquant** (identité, structure 2 colonnes) |
| A2 | Accès rapides : titre « Nos services » et 4 cartes avec **pictogramme rose sur fond rose clair** | 4 cartes sans titre ni pictogramme | Important |
| A3 | Domaines 3 × 3 : **icône blanche sur pavé vert**, titre, description, **chevron ›** | Icône verte au trait, sans pavé ni chevron ; fond de section vert clair (maquette : blanc) | Important (étape 4 pour les icônes) |
| A4 | Publications récentes (3 cartes) **et bandeau partenariat côte à côte** (2/3 + 1/3), bandeau en carte verte arrondie | Publications sur toute la largeur, puis bandeau vert pleine largeur | Important |
| A5 | Publications : cartes de démonstration (« 12 nov. 2026 »…) | « Aucune publication n'est disponible » : **correct**, aucune donnée fictive | Conforme |
| A6 | Bloc **Fondateur** (WF-01 ⑥, maquette p. 2) | Retiré le 22/12/2026, sur votre décision (profil seulement sur `/fondateur`). **Conflit** : voir § 9. | — (décision) |
| A7 | Infolettre dans le pied de page (maquette) | Section « Restez informé(e) » rose clair au-dessus du pied de page ; bouton « S'inscrire » **vert** (maquette : rose action) | Important |
| A8 | Mobile (WF-02) : publications en **carrousel 1 carte avec points** ; domaines en liste à 1 colonne | Liste verticale (aucune publication) ; domaines en cartes empilées | Mineur |

## 5. À propos (`/:lang/a-propos`)

| # | Maquette (PDF p. 3) | Site actuel | Classe |
|---|---|---|---|
| P1 | **Bandeau de page vert foncé** : fil d'Ariane, H1 blanc, chapeau, croix décorative | Fond blanc ; fil d'Ariane, H1 vert, chapeau | Important |
| P2 | Histoire, mission, vision : cartes **teintées** (blanc, vert clair, rose clair), numéros roses discrets | 3 cartes blanches ; numéros roses grands | Mineur |
| P3 | Valeurs : 7 cartes avec icônes **roses** | 7 cartes avec icônes **vertes**, fond de section vert clair | Mineur |
| P4 | Nature de l'organisation (bloc vert) et gouvernance (organigramme) | Masqués : contenus encore en brouillon (« À valider », § 22) — **correct** | Conforme |
| P5 | Carte « Notre fondateur » à côté de la gouvernance | Retirée (décision du 22/12/2026) : voir § 9 | — (décision) |

## 6. Domaines d'expertise (`/:lang/expertise`, fiches)

| # | Maquette (PDF p. 5) | Site actuel | Classe |
|---|---|---|---|
| D1 | Bandeau de page vert foncé (comme P1) | Fond blanc | Important |
| D2 | Carte : **icône blanche sur pavé vert**, numéro **rose clair** à droite, titre, description, **bouton rose « En savoir plus ›»** | Icône verte au trait, numéro rose foncé grand, lien texte vert « En savoir plus → » | Important (icônes : étape 4) |
| D3 | Icônes thématiques (personnes, bâtiment, graphique, sceau, presse-papiers, hôpital, mégaphone, écran, fiole) | Icônes maison au trait ; bibliothèque à choisir (étape 4) | Important |

## 7. Recherche et publications (`/:lang/recherche`, `/:lang/publications`)

| # | Maquette (PDF p. 6, `recherche-publications-desktop.html`) | Site actuel | Classe |
|---|---|---|---|
| R1 | Bandeau vert foncé « Recherche et publications » avec fil d'Ariane | `/publications` : bandeau clair avec filet rose, fil d'Ariane **sous** le bandeau. `/recherche` : page de présentation distincte (décision § 4.2). | Important |
| R2 | Colonne de filtres (catégorie, année, avec compteurs), recherche et pastilles de catégories | **Filtres et recherche absents tant qu'aucune publication n'est publiée** (état vide seul). À vérifier avec des données d'essai. | Important |
| R3 | Compteurs de la maquette (12, 8, 10, 40…) | Compteurs calculés en base (`publication_facets`) — **correct** ; à ne jamais remplacer par ceux de la maquette | Conforme |
| R4 | Cartes : badge de catégorie, titre, date et auteur, « Lire l'article » (contour rose), « Télécharger (PDF) » (contour vert) | Non vérifiable sans publication (aucune donnée fictive chargée) | — |

## 8. Partenariats et contact (`/:lang/partenariats`, `/:lang/contact`)

| # | Maquette (PDF p. 7, `partenariats-contact-desktop.html`) | Site actuel | Classe |
|---|---|---|---|
| C1 | **Une page en 3 colonnes** : partenaires, collaboration et bouton ; formulaire ; coordonnées, réseaux et carte du fondateur | **Deux pages** `/partenariats` et `/contact` (décision § 4.2, routes séparées). Mise en page en sections empilées. | Important (structure à rapprocher, routes conservées) |
| C2 | Bandeau de page vert foncé | Fond blanc | Important |
| C3 | Types de partenaires : pavés gris clair compacts (icône et libellé) | Cartes avec titre et description (descriptions de l'API) | Mineur |
| C4 | « Collaborons… » : **carte verte**, liste cochée, bouton blanc « Devenir partenaire » | Axes en pavés vert clair ; carte **rose clair** avec bouton rose | Important |
| C5 | Formulaire : champ **« Objet »** (liste) | **Déjà présent** depuis M5 (`subject` : question générale, partenariat, assistance technique, autre), avec DTO, migration et validation serveur. **Aucun ajout nécessaire.** | Conforme |
| C6 | Carte fondateur sur la page contact | Retirée (décision du 22/12/2026) | — (décision) |

## 9. Conflits et décisions à prendre (à trancher avant les étapes concernées)

1. **Bloc Fondateur sur l'accueil, l'À propos et le contact** : le wireframe WF-01 et la maquette le montrent, mais vous avez décidé le 22/12/2026 de le retirer (« liens seulement »). Je propose de **garder votre décision**, plus récente, sauf avis contraire.
2. **4ᵉ bloc du pied de page** (étape 3) : « Fondateur » (cahier § 4.4) ou « Infolettre » (WF-01 et maquette). Si c'est l'infolettre, le formulaire de l'accueil peut rejoindre le pied de page (il reste masqué tant que l'infolettre est désactivée).
3. **Menu** : 7 entrées regroupées (maquette) ou 9 à 10 entrées séparées (WF-01 et site). Le regroupement visuel reste compatible avec les routes séparées (§ 4.2), par exemple « Recherche et publications ▾ ». Avec 10 entrées, le menu ne tient pas sur une ligne entre 1024 et 1279 px : solution compacte à choisir (étape 2).
4. **Surtitre du hero** : « KONSILTASYON · RECHÈCH » (maquette) ou « FÒMASYON · RECHÈCH » (votre décision du 21/12/2026). Je propose de **garder Fòmasyon**.
5. **Hero** : passer au fond vert clair avec l'illustration du logo à droite (maquette), ou garder le fond vert foncé actuel.
6. **Second téléphone** : `+1 (912) 915 1830` (site) ou `+509 912 915-1830` (maquette) : format et indicatif à valider.

## 10. Synthèse

| Classe | Nombre | Principaux |
|---|---|---|
| **Bloquant** | 6 | T1 polices non chargées · T2 rose action · H1 structure de l'en-tête · H2 menu sur 2 lignes · F1 4ᵉ bloc du pied de page (décision) · A1 hero |
| **Important** | 22 | T3, T4 · H3, H5–H7 · F2, F5, F6 · A2–A4, A7 · P1 · D1–D3 · R1, R2 · C1, C2, C4 |
| **Mineur** | 10 | T5 · H4, H8, H9 · F3, F4 · A8 · P2, P3 · C3 |
| Conforme | 7 | T6 · F7 · A5 · P4 · R3 · C5, et l'absence de ressource externe |

**Non vérifiable dans l'état actuel**
- Cartes de publications et filtres du catalogue : aucune publication publiée, et aucune donnée fictive ne doit être chargée. Je propose un jeu d'essai local (`DEMO_SEED_FILE`, jamais commité) pour les captures de l'étape 5.
- Écrans d'administration : hors périmètre des captures publiques.

---

## 11. Suivi des corrections (étapes 1 à 6, mis à jour le 22/12/2026)

Les commits de la branche `feature/ux-ui-v2` sont les suivants :

| Commit | Étape | Contenu |
|---|---|---|
| `d675305` | 1 et 1b | Jetons de conception et alignement sur le Guide UI |
| `20b371c` | 2 | En-tête en deux bandes et menu regroupé |
| `8a61f36` | 3 | Pied de page en quatre blocs et plan du site |
| `b25f458` | 4 | Icônes Health Icons des domaines d'expertise |
| `21354bd` | 5 | Hero, bandeau de page et mises en page de la maquette |

Les captures « après » se trouvent dans `apres/<page>--<largeur>.png`. Ce sont les mêmes 16 pages à 5 largeurs, prises sur la même démo, sans jeu d'essai. Le tableau avant/après et les contrôles de l'étape 6 sont dans `avant-apres.md`.

### Écarts Bloquant et Important

| # | Statut | Correction |
|---|---|---|
| T1 | **Corrigé** (1) | Poppins et Inter hébergées avec le site (@fontsource), sans CDN. |
| T2 | **Corrigé** (1) | Rose action `#C8246E`. `--color-pink-strong` est supprimé. |
| T3 | **Corrigé** (1) | Jeton `--color-pink-text` `#A3195B` pour les libellés et les numéros. |
| T4 | **Corrigé** (1) | `tokens.css` complet (ombres, rayons, focus) ; valeurs codées en dur remplacées. |
| H1 | **Corrigé** (2) | Deux bandes : bande blanche (logo, signature, langues, recherche, contact) et bande verte du menu. |
| H2 | **Corrigé** (2) | Menu sur une ligne de 1024 à 1440 px. Entre 1024 et 1279 px, les dernières rubriques passent dans « Plus ▾ ». |
| H3 | **Corrigé** (2) | 7 entrées regroupées (migration `0014_menu_regroupe.sql`). Les routes restent séparées (§ 4.2). |
| H5 | **Corrigé** (2) | Champ « Rechercher sur le site… » visible sur ordinateur. |
| H6 | **Corrigé** (2) | Sous-menus accessibles au clavier (bouton, `aria-expanded`, Échap). |
| H7 | **Corrigé** (2) | Mobile : loupe et menu dans la barre ; langues et contact dans le menu. |
| F1 | **Corrigé** (3) | 4ᵉ bloc : Infolettre (décision). |
| F2 | **Corrigé en partie** (3) | Lien « Plan du site » et page `/plan-du-site`. Les mentions légales et la politique de confidentialité attendent leurs textes validés (décision). |
| F6 | **Signalé, non modifié** | Indicatif du second téléphone, à valider par l'institution. |
| A1 | **Corrigé** (5) | Hero vert clair en deux colonnes, avec le symbole du logo officiel recadré. |
| A2 | **Corrigé** (5) | Titre « Nos services » visible, pictogrammes roses sur rose clair. |
| A3 | **Corrigé** (4, 5) | Icône blanche sur pavé vert, chevron ›, fond blanc. |
| A4 | **Corrigé** (5) | Publications récentes et carte partenariats côte à côte (2/3 et 1/3). |
| A7 | **Corrigé** (3) | Infolettre dans le pied de page, bouton rose action. |
| P1, D1, R1, C2 | **Corrigé** (5) | Bandeau vert foncé commun (`PageBanner`) : fil d'Ariane, H1, chapeau, croix et arc décoratifs. |
| D2 | **Corrigé** (4, 5) | Pavé vert et bouton rose « En savoir plus › ». Les numéros restent en rose texte, car un rose clair serait illisible sur blanc. |
| D3 | **Corrigé** (4) | Health Icons pleines (CC0), voir `identite-visuelle/LICENCES-ICONES.md`. |
| R2 | **Vérifié, conforme** | Avec un jeu d'essai local (`DEMO_SEED_FILE`, titres « [ESSAI] », jamais commité), les filtres, les compteurs calculés en base, la recherche et les cartes s'affichent. Quand le catalogue est vide, ils restent masqués, comme prévu. |
| R4 | **Vérifié** | Cartes : badge, titre, date et auteur, « Lire ». « Télécharger (PDF) » n'apparaît que si la publication a un PDF. |
| C1, C4 | **Corrigé** (5) | `/partenariats` en deux colonnes : types en pavés, carte verte « Collaborons… » avec les axes cochés et le bouton blanc. `/contact` : formulaire et coordonnées. |

### Écarts mineurs

| # | Statut |
|---|---|
| T5 | Corrigé (1) : focus rose action `#C8246E`, blanc sur fond vert. |
| H4 | Inchangé : filet rose sous l'onglet actif et `aria-current` (conforme à la consigne). |
| H8, H9 | Non traités : menu compact dès moins de 1024 px ; marge latérale de 16 px à 1024 px. |
| F3 | Corrigé (3) : titre « Nos coordonnées ». |
| F4 | Corrigé en partie (3) : liens sur deux colonnes ; « Áreas de especialización » (es) passe encore sur deux lignes à 1024 px. |
| F5 | Constat erroné (voir le tableau du § 3) ; icônes ajoutées (3). |
| F8 | Corrigé (3) : signature traduite dans chaque langue. |
| A8, P2, P3, C3 | Non traités : carrousel mobile, teinte des cartes d'À propos, couleur des icônes des valeurs. Pour C3, les pavés sont compacts mais gardent les descriptions de l'API. |

### Conflits du § 9 : décisions prises

1. Bloc Fondateur : décision du 22/12/2026 maintenue (liens seulement).
2. 4ᵉ bloc du pied de page : Infolettre.
3. Menu : 7 entrées regroupées, avec « Plus ▾ » entre 1024 et 1279 px.
4. Surtitre du hero : « Fòmasyon · Rechèch ».
5. Hero : fond vert clair avec le symbole du logo. Bandeau des pages intérieures : vert foncé du PDF.
6. Second téléphone : non modifié, à valider.
