# Plan de développement — PIWÈT SANTE AYITI

**Version** 1.0 · décembre 2026
**Références** : cahier technique et fonctionnel V2.0 (§ 3, 11, 14, 15, 19 à 22) ; [threat-model.md](../05-architecture-securite/threat-model.md) ; [matrice-permissions.md](../05-architecture-securite/auth-rbac/matrice-permissions.md) ; règles du [`CLAUDE.md`](../../CLAUDE.md).

---

## 1. Découpage en modules

Chaque module est livré complet : migration + RLS + module NestJS + pages React + traductions (HT/FR/ES/EN) + tests (voir § 6, « Définition de terminé »). **Chaque module livre aussi sa propre administration** (routes `/admin/*` et écrans de gestion de ses contenus) ; M7 apporte l'espace d'administration transversal (décision du 20/12/2026, § 7).

| Module | Frontend React | Backend NestJS | Supabase |
|---|---|---|---|
| **M0 Socle** | Layout, router, i18n (4 langues), header / footer ; stratégie de pré-rendu ou SSR retenue au cadrage | ConfigModule (validation des variables), HealthModule, AuthModule (JWT Supabase, guard global, `RolesGuard`), filtre d'exception global, helmet ; **MediaModule minimal** (téléversement contrôlé d'images dans `public-site-media`) | Migration initiale (types, `admin_profiles`, `audit_logs`, `media_assets`, schéma `private`), RLS de base, buckets Storage |
| **M1 Institution** | Accueil, À propos, Fondateur | AboutModule, FounderModule, ContentModule (pages, menus, paramètres) | `pages`, `institution_values`, `governance_bodies`, `founder_profile`, `site_settings`, `navigation_items`, `social_links` + traductions |
| **M2 Expertise & Services** | Liste + détail des 9 domaines et 8 services | ExpertiseModule, ServicesModule | `expertise_domains`, `services` + traductions ; seed (§ 7.1, 7.2) |
| **M3 Publications** | Catalogue, filtres catégorie / année, pagination, fiche, téléchargement PDF | PublicationsModule, MediaModule complet (PDF, bucket privé, URL signées, déplacement à la publication) | `publications`, `publication_translations`, `media_assets`, buckets `public-publications` / `private-editorial` |
| **M4 Actualités** | Liste + détail | NewsModule | `news` + traductions |
| **M5 Partenariats & Contact** | Page partenariats, formulaire de contact | PartnershipsModule, ContactModule (rate limit, honeypot) | `partnership_types`, `partnership_axes` + traductions, `private.contact_messages` |
| **M6 Recherche globale** | Barre de recherche, page de résultats | SearchModule | Index plein texte (`search_vector`, `unaccent`, GIN), vue `search_index` |
| **M7 Administration** | Espace `/admin` transversal : connexion, MFA, tableau de bord, gestion des utilisateurs et des rôles, journal d'audit | AdminModule, AuditModule | `admin_profiles`, `audit_logs` (politiques, purge) |
| **M8 Infolettre** *(si validée)* | Formulaire d'inscription, désabonnement | NewsletterModule (double confirmation) | `private.newsletter_subscribers` |
| **M9 SEO & performance** | Pré-rendu ou SSR, balises meta localisées, sitemap, partage social | Cache des réponses publiques | Index de performance |

### État au 21 décembre 2026

| Élément | État |
|---|---|
| Initialisation React (Vite) / NestJS / Supabase CLI | Fait |
| Préfixe `/api/v1`, `ValidationPipe`, CORS, throttler global | Fait (à durcir en M0 : voir threat-model § 6) |
| Protocole de sécurité (threat model, politique, matrice, RLS / Storage rédigés) | Fait, validé ; SQL rédigé mais **jamais exécuté** (à valider en M0) |
| CI (lint, build, tests, audit) — actions `checkout` et `setup-node` en v7 | Fait |
| Dependabot (npm frontend et backend chaque semaine, actions chaque mois ; `vitest` et `@vitest/*` regroupés) | Fait |
| Protection de `main` et `develop` : PR obligatoire, checks `backend` et `frontend`, branche à jour, administrateurs inclus | Fait |
| Garde de `main` (`garde-main.yml`, check `source-main` exigé) : PR vers `main` depuis `develop` ou `hotfix/*` seulement | Fait |
| Labels et issues GitHub des modules M0 à M9 (#7 à #16) | Fait |
| Environnements (développement, préproduction) et pipeline de déploiement | À faire en M0 |
| Le reste de M0 | À faire au Sprint 1 |

## 2. Priorisation MoSCoW

| Priorité | Contenu |
|---|---|
| **Must** | M0, M1, M2, M3, M5 ; administration des contenus ; RLS ; 4 langues HT / FR / ES / EN |
| **Should** | M4 ; M6 ; gestion des médias ; SEO / SSR (M9) |
| **Could** | M8 (infolettre) ; rôle Traducteur ; état « En révision » ; programmation des publications |
| **Won't** (§ 3.4) | Dossier patient, prise de rendez-vous, paiement en ligne, données médicales (ainsi que système hospitalier, téléconsultation, prescription) |

## 3. Rôles de l'équipe

| Rôle | Responsabilités principales | Modules / livrables |
|---|---|---|
| **Chef de projet / architecte** | Cadrage, backlog, arbitrages, architecture, revues de code et de sécurité, validation des modules, lien avec l'institution | Tous ; livrables 3, 8 |
| **Développeur frontend** | Pages publiques, composants, i18n, responsive, accessibilité, espace `/admin`, SEO | Livrables 1, 6, 7 |
| **Développeur backend** | Modules NestJS, API REST documentée, migrations, RLS, Auth, Storage, tests API | Livrables 2, 3 |
| **Designer UI** | Maquettes détaillées, guide UI, états des composants (vide, erreur, chargement), version mobile des pages manquantes | Livrable 1 (avec le frontend) |
| **Institution (contenus / traductions)** | Textes validés, traductions HT / FR / ES / EN, catalogue des publications et PDF, gouvernance, décisions du § 22 | Livrables 4, 5, 6 |
| **QA** | Plan de tests, recette fonctionnelle, multilingue, responsive, sécurité, rapport de recette | Livrable 9 |

## 4. Calendrier (12 semaines, sprints de 2 semaines)

Date de démarrage à fixer ; les semaines sont numérotées S1 à S12.

| Semaines | Phase (§ 21.2) | Contenu | Résultat attendu | Livrables (§ 21.1) |
|---|---|---|---|---|
| **S1–S2** | 1. Cadrage + 2. Conception | Validation des contenus, menus, langues, rôles, hébergement ; inventaire des publications ; décisions du § 22 ; contrats API ; schéma de données ; **décision pré-rendu / SSR** | Spécifications validées, backlog priorisé, contrats API et schéma approuvés | Préparation de 4, 5, 6 |
| **S3–S4** | 3. Socle technique — **Sprint 1 : M0** | Layout, router, i18n, header / footer ; Config, Health, Auth ; MediaModule minimal ; migration initiale, RLS de base, buckets ; environnements de développement et de préproduction ; pipeline de déploiement | Socle déployé en préproduction | 1, 2, 3 (base), 6 (structure) |
| **S5–S6** | 4. Frontend + API — **Sprint 2 : M1 + M2** | Accueil, À propos, Fondateur ; 9 domaines, 8 services ; seed | Pages institutionnelles de bout en bout | 1, 2, 3, 4 |
| **S7–S8** | 4. Frontend + API — **Sprint 3 : M3 + M5** | Catalogue, filtres, fiche, PDF, médias ; partenariats, formulaire de contact | Catalogue et contact opérationnels | 1, 2, 3, 5 |
| **S9–S10** | 5. Administration — **Sprint 4 : M7 + M4 + M6** | Espace `/admin` transversal (connexion, tableau de bord, rôles, audit) ; actualités ; recherche globale. M4 et M6 sont reportés après le lancement si la capacité manque | Autonomie éditoriale | 1, 2, 3, 7 |
| **S11** | 6. Recette | Tests du § 20 (fonctionnel, administration, API, base, multilingue, responsive, SEO, sécurité) ; corrections ; validation des traductions | Rapport de recette, aucun blocage critique ou élevé (§ 20.1) | 9 |
| **S12** | 6. Lancement | Mise en production, formation de l'équipe, documentation remise, transfert | Site en ligne, institution autonome | 8 ; livraison de 1 à 9 |

M8 (infolettre, Could) et M9 (SEO / SSR, Should) n'ont pas de sprint dédié : M9 est réparti entre la décision prise au cadrage (S1–S2), la structure posée en M0 et le contrôle en recette ; M8 n'est engagé qu'après validation et selon la capacité restante.

## 5. Condition critique et dépendances externes

> **Le catalogue réel des publications et leurs fichiers PDF doivent être fournis avant S7** (début du Sprint 3, M3). Sans eux, le module Publications ne peut être recetté avec des données authentiques ; les 6 exemples des maquettes ne sont pas chargés comme données réelles (§ 8.5, annexe E).

Autres éléments à obtenir de l'institution (§ 22), avec l'échéance qui en découle :

| Élément | Nécessaire pour | Échéance |
|---|---|---|
| Langue par défaut (HT ou FR), menu final, rôles et personnes habilitées | M0 (i18n, routes, comptes) | Fin S2 |
| Hébergement, domaine, DNS, e-mail sortant, région Supabase | Préproduction (Sprint 1) | Fin S2 |
| Statut juridique, gouvernance, profil et portrait du fondateur | M1 | Avant S5 |
| Textes des 9 domaines et 8 services dans les 4 langues | M2 | Avant S5 |
| Catalogue des publications, catégories, auteurs, couvertures, PDF | M3 | **Avant S7** |
| URL des réseaux sociaux, coordonnées publiques | M1 / M5 (header, footer, contact) | Avant S7 |
| Actualités réelles | M4 | Avant S9 |
| Décision infolettre, notification e-mail des messages | M5, M8 | Avant S7 |
| Mentions légales, politique de confidentialité | Lancement | Avant S11 |

## 6. Définition de terminé (par module)

Un module n'est terminé que si :
1. la migration crée les tables **avec** RLS et politiques dans le même fichier, et `99_verifications.sql` renvoie zéro ligne ;
2. le module NestJS a un DTO et un guard explicite par route, et filtre `status = 'published'` sur les routes publiques ;
3. les pages React gèrent les états chargement, vide, erreur, succès et introuvable, et sont vérifiées à 1440, 1024, 768, 390 et 360 px ;
4. les textes d'interface existent dans les 4 langues ; une traduction de contenu manquante est signalée ;
5. les tests passent, y compris les tests d'accès refusé des routes admin (401, 403, 400, 404) ;
6. la CI est verte (lint, build, tests, `npm audit --audit-level=high`) et la checklist sécurité de la PR est remplie ;
7. le threat model est mis à jour si le module ajoute une surface d'attaque ;
8. le module est validé par le chef de projet avant de passer au suivant.

## 7. Points de vigilance et décisions

Les quatre premières propositions ont été **validées le 20 décembre 2026** et intégrées aux §§ 1 et 4.

| Point | Risque | Décision |
|---|---|---|
| L'administration des contenus est *Must*, mais M7 n'arrive qu'en S9–S10 | Les contenus de M1 à M5 ne seraient modifiables que par seed ou migration pendant 6 semaines ; le Sprint 4 serait surchargé | Chaque module livre aussi ses routes `/admin/*` et ses écrans de gestion ; M7 apporte l'espace transversal (connexion, tableau de bord, rôles, audit) |
| SEO / SSR (M9) sans sprint, alors que le choix pré-rendu / SSR conditionne l'architecture frontend posée en M0 | Refonte coûteuse si la décision vient après M1 | Trancher en S1–S2 (pré-rendu des pages publiques avec Vite ou passage à un framework React avec rendu serveur) |
| Le module Media est planifié en M3, mais M1 et M2 ont besoin d'images (portrait du fondateur, images des domaines) | Blocage de M1–M2 ou médias codés en dur | Avancer en M0 ou M1 le minimum de MediaModule (téléversement contrôlé dans `public-site-media`) ; M3 ajoute les PDF et le bucket privé |
| Dépendance aux contenus de l'institution (§ 5) | Retard de recette, données de démonstration en production | Suivre les échéances du § 5 à chaque fin de sprint ; aucune donnée de démonstration publiée (§ 22) |
| Charge du Sprint 4 (M7 + M4 + M6) | Débordement sur la recette | M4 et M6 sont *Should* : les reporter après le lancement si la capacité manque |
