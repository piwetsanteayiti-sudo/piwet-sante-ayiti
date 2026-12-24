# Matrice des permissions — PIWÈT SANTE AYITI

**Version** 1.0 · décembre 2026 · branche `feature/M0-securite`
**Références** : cahier V2.0 § 11.1 à 11.3, § 16, § 17.1 ; [politique-securite.md](../politique-securite.md) ; [threat-model.md](../threat-model.md).

## Règle fondamentale

**Tout ce qui n'est pas explicitement autorisé dans cette matrice est refusé.** Le refus s'applique dans l'API NestJS (guard JWT global + `RolesGuard`) et en base (RLS sans politique = aucun accès). Une case vide, une ressource ou une action absente signifie **refusé**.

## Rôles

| Code | Rôle | Authentification | Stockage du rôle |
|---|---|---|---|
| **V** | Visiteur | Anonyme | — |
| **T** | Traducteur (optionnel) | Supabase Auth + `admin_profiles.is_active` | `admin_profiles.role = 'translator'` |
| **E** | Éditeur | Supabase Auth + `admin_profiles.is_active` | `admin_profiles.role = 'editor'` |
| **A** | Administrateur | Supabase Auth + `admin_profiles.is_active` + **MFA obligatoire** (jeton `aal2`, décision M7 du 21/12/2026) | `admin_profiles.role = 'admin'` |

Les rôles ne sont **pas hiérarchiques par héritage implicite** : chaque route déclare la liste exacte des rôles autorisés (`@Roles('admin', 'editor')`).

## Actions

| Action | Signification |
|---|---|
| Lire publié | Lire un contenu `status = 'published'` (site public ou administration) |
| Lire brouillon | Lire un contenu `draft`, `review` ou `archived` (administration uniquement) |
| Créer | Créer un nouvel enregistrement (état initial `draft`) |
| Modifier | Modifier les champs non traduits et la traduction dans la langue par défaut |
| Traduire | Créer ou modifier les traductions (`*_translations`) dans les langues ht, fr, es, en |
| Publier | Passer à `published` (ou dépublier vers `draft`) |
| Archiver | Passer à `archived` (retrait du site public, conservation dans l'administration) |
| Supprimer | Suppression physique |

## Matrice Ressource × Action

Chaque case liste les rôles autorisés. `—` = refusé à tous ; `n/a` = action sans objet pour cette ressource. Les numéros renvoient aux conditions sous le tableau.

| Ressource | Lire publié | Lire brouillon | Créer | Modifier | Traduire | Publier | Archiver | Supprimer |
|---|---|---|---|---|---|---|---|---|
| Pages institutionnelles (`pages`) | V T E A | T E A | E A | E A | T E A | E A ⁽¹⁾ | E A ⁽¹⁾ | — ⁽²⁾ |
| À propos : valeurs, gouvernance | V T E A | T E A | A | E A | T E A | E A ⁽¹⁾ | A | — ⁽²⁾ |
| Navigation (`navigation_items`) | V T E A | T E A | A | A | T E A | A | A | — ⁽²⁾ |
| Domaines d'expertise (9) | V T E A | T E A | A ⁽³⁾ | E A | T E A | E A ⁽¹⁾ | A | — ⁽²⁾ |
| Services (8) | V T E A | T E A | A ⁽³⁾ | E A | T E A | E A ⁽¹⁾ | A | — ⁽²⁾ |
| Axes de recherche | V T E A | T E A | E A | E A | T E A | E A ⁽¹⁾ | E A | — ⁽²⁾ |
| Publications | V T E A | T E A | E A | E A | T E A | A ⁽⁴⁾ | E A | — ⁽²⁾ |
| Actualités (`news`) | V T E A | T E A | E A | E A | T E A | A ⁽⁴⁾ | E A | — ⁽²⁾ |
| Partenariats (types, axes) | V T E A | T E A | E A | E A | T E A | E A ⁽¹⁾ | E A | — ⁽²⁾ |
| Fondateur (`founder_profile`) | V T E A | T E A | n/a ⁽⁵⁾ | E A | T E A | A | A | — |
| Médias (`media_assets` + Storage) | V ⁽⁶⁾ T E A | T E A ⁽⁷⁾ | E A | E A | n/a | E A ⁽⁸⁾ | n/a | A ⁽⁹⁾ |
| Messages de contact (`contact_messages`) | n/a | A ⁽¹⁰⁾ | V ⁽¹¹⁾ | A ⁽¹²⁾ | n/a | n/a | A | A ⁽¹³⁾ |
| Infolettre (`newsletter_subscribers`) | n/a | A | V ⁽¹¹⁾ | A ⁽¹⁴⁾ | n/a | n/a | n/a | A ⁽¹³⁾ |
| Paramètres (`site_settings`, `social_links`) | V T E A | A | A | A | A ⁽¹⁵⁾ | A | n/a | A |
| Utilisateurs / rôles (`admin_profiles`) | n/a | A ⁽¹⁶⁾ | A | A ⁽¹⁷⁾ | n/a | n/a | A ⁽¹⁸⁾ | — ⁽¹⁹⁾ |
| Journal d'audit (`audit_logs`) | n/a | A | — ⁽²⁰⁾ | — | n/a | n/a | n/a | — ⁽²¹⁾ |

### Conditions

1. **Publier / archiver par l'Éditeur** : le cahier (§ 11.2) laissait la règle ouverte. Décision (20/12/2026) : l'Éditeur publie les contenus institutionnels (pages, à propos, domaines, services, recherche, partenariats). Si le workflow « En révision » est activé plus tard, l'Éditeur passera le contenu en `review` et l'Administrateur publiera.
2. **Suppression physique** : **refusée pour tous les contenus éditoriaux** depuis M7 (décision du 21/12/2026, § 15.2) : on archive (`status = 'archived'`). Les routes `DELETE` des actualités et des partenariats sont retirées, et la migration 0009 retire le droit `DELETE` à `service_role` sur les tables de contenus et de traductions (vérification 13). Restent supprimables : un média jamais utilisé (note 9), un message de contact (note 13), un paramètre.
3. **Listes fermées** : les 9 domaines et les 8 services sont fixés par le cahier (§ 7.1, 7.2) et chargés par le seed ; seul l'Administrateur peut en ajouter.
4. **Publications et actualités** : publication réservée à l'Administrateur, car un contenu de santé falsifié publié au nom de l'institution est le risque d'intégrité principal (menace M21). Décision du 20/12/2026. La publication d'une publication déplace son PDF vers `public-publications`.
5. **Fondateur** : profil unique créé par le seed, jamais créé ni supprimé depuis l'interface.
5 bis. **Texte de référence (M1, à valider)** : « Modifier » couvre la traduction dans la langue de référence. Les textes sources étant en français (langue de repli), l'API réserve la traduction `fr` à l'Éditeur et à l'Administrateur ; le Traducteur gère `ht`, `es` et `en`. La langue par défaut du site (HT) reste traduisible par le Traducteur.
6. **Médias publiés** : le Visiteur lit les fichiers des buckets `public-site-media` et `public-publications` par leur URL publique, jamais les métadonnées de `media_assets` ni la liste des fichiers.
7. **Fichiers privés** : `private-editorial` lu uniquement par URL signée de courte durée, générée par l'API après contrôle du rôle. Le Traducteur peut prévisualiser, pas téléverser.
8. **Publier un média** : le déplacer de `private-editorial` vers un bucket public. Pour un PDF de publication, l'opération suit la règle de publication de la publication (condition 4).
9. **Suppression d'un média** : uniquement s'il n'est référencé par aucun contenu (`ON DELETE RESTRICT` sur `publications.pdf_id`).
10. **Lecture des messages** : Administrateur uniquement (décision du 20/12/2026).
11. **Création publique** : uniquement via `POST /contact` et `POST /newsletter/subscriptions` (routes `@Public()`, rate limit renforcé, honeypot). Le Visiteur ne relit jamais ce qu'il a envoyé.
12. **Modifier un message** : uniquement le statut (`nouveau`, `en_cours`, `traite`, `archive`), `internal_notes` et `handled_by`. Le contenu envoyé par le visiteur n'est jamais modifiable.
13. **Suppression des données personnelles** : par la purge planifiée selon la durée de conservation, ou sur demande de la personne concernée.
14. **Désabonnement** : le Visiteur se désabonne par un lien à jeton unique envoyé par e-mail. Ce lien n'expose aucune autre donnée. L'Administrateur peut aussi désabonner.
15. **Paramètres traduits** (ex. slogan) : réservés à l'Administrateur, car le Traducteur n'a aucun droit sur les paramètres globaux (§ 11.2).
16. **Profils** : l'Administrateur lit tous les profils ; chaque utilisateur peut lire **son propre** profil (rôle, état), via l'API uniquement.
17. **Changement de rôle** : Administrateur uniquement. Personne ne modifie son propre rôle. L'API refuse de rétrograder ou de désactiver le dernier Administrateur actif. Chaque changement est audité.
18. **Archiver un utilisateur** : le désactiver (`active = false`) et bloquer le compte Supabase Auth.
19. **Suppression d'un utilisateur** : refusée. Un compte qui a agi reste référencé par `audit_logs` (`ON DELETE RESTRICT`).
20. **Création d'entrées d'audit** : uniquement par l'API, automatiquement, lors des actions sensibles. Aucune saisie manuelle, aucune route d'écriture.
21. **Journal en ajout seul** : aucune modification ni suppression par l'application ; seule la purge planifiée (12 mois) supprime des lignes.

## Correspondance avec les routes

| Routes (§ 16) | Garde |
|---|---|
| `GET` publics du § 16.1 | `@Public()` ; service filtré `status = 'published'` |
| `POST /contact`, `POST /newsletter/subscriptions` | `@Public()` ; `@Throttle` renforcé |
| `POST /newsletter/confirmations`, `POST /newsletter/unsubscriptions` (M8) | `@Public()` ; `@Throttle` renforcé ; jeton dans le corps, comparé par son empreinte (note 14) |
| `/admin/pages`, `/admin/about`, `/admin/expertise`, `/admin/services`, `/admin/partnerships` | `@Roles` selon la ligne correspondante ; route de changement de statut séparée |
| `/admin/publications`, `/admin/news` | Idem ; `PATCH …/:id/status` vers `published` : `@Roles('admin')` |
| `/admin/navigation` (M7) | Lecture (`GET`, `GET /:id`) : `translator`, `editor`, `admin` ; `POST`, `PATCH /:id`, `PATCH /:id/status` : `admin` ; `PUT /:id/translations/:locale` : `translator`, `editor`, `admin` (`fr` : `editor`, `admin`) ; pas de suppression (archiver) |
| `/admin/settings` (M7) | `@Roles('admin')` sur `GET`, `PATCH` et `PATCH /social-links/:network` (note 15) ; ni création ni suppression de réseau (liste fermée de la migration) |
| `/admin/dashboard`, `/admin/translations` (M7) | `translator`, `editor`, `admin` ; compteurs des messages de contact renvoyés à `admin` seulement (note 10) |
| `/admin/pages` (M1) | Lecture : `translator`, `editor`, `admin` ; création, modification, `PATCH /:id/status` : `editor`, `admin` ; `PUT /:id/translations/:locale` : `translator`, `editor`, `admin` (`fr` : `editor`, `admin`) ; pas de suppression (archiver) |
| `/admin/about` (M1) | `GET` : `translator`, `editor`, `admin` ; `POST values`, `POST governance` : `admin` ; `PATCH` (champs) et `PATCH …/status` : `editor`, `admin`, sauf `archived` : `admin` ; traductions : comme `/admin/pages` |
| `/admin/founder` | Lecture : `translator`, `editor`, `admin` ; modification : `editor`, `admin` ; traductions : comme `/admin/pages` ; `PATCH /status` (publier, archiver) : `admin` ; ni création ni suppression |
| `/admin/expertise`, `/admin/services` (M2) | Lecture : `translator`, `editor`, `admin` ; `POST` : `admin` (listes fermées, note 3) ; `PATCH /:id` : `editor`, `admin` ; `PATCH /:id/status` : `editor`, `admin`, sauf `archived` : `admin` ; traductions : comme `/admin/pages` ; pas de suppression (archiver) |
| `/admin/publications` (M3) | Lecture : `translator`, `editor`, `admin` ; `POST`, `PATCH /:id` : `editor`, `admin` ; traductions : comme `/admin/pages` ; `PATCH /:id/status` : `editor`, `admin`, mais publier et dépublier (quitter `published` pour `draft` ou `review`) : `admin` seulement (note 4, contrôle dans le service selon le statut courant), archiver : `editor`, `admin` ; pas de suppression |
| `/admin/news` (M4) | Lecture : `translator`, `editor`, `admin` ; `POST`, `PATCH /:id` : `editor`, `admin` ; traductions : comme `/admin/pages` ; `PATCH /:id/status` : `editor`, `admin`, mais publier, programmer (`publishedAt` futur), changer la date et dépublier : `admin` seulement (note 4, contrôle dans le service selon le statut courant), archiver : `editor`, `admin` ; pas de suppression (note 2, route retirée en M7) |
| `/admin/media` (M3, lecture enrichie M7 PR C2) | Lecture (`GET` filtrable par `kind` image ou pdf, avec nombre d'utilisations et miniature ; `GET /:id` avec URL signée d'aperçu et contenus qui utilisent le média) : `translator`, `editor`, `admin` (note 7) ; `POST` (dépôt) et `PATCH /:id` (texte alternatif seulement) : `editor`, `admin` ; `DELETE /:id` : `admin` (note 9 ; 409 si le média est relié à un contenu). Le déplacement vers un bucket public n'a pas de route : il suit la publication du contenu (note 8) |
| `/admin/partnerships/types`, `/admin/partnerships/axes` (M5) | Lecture : `translator`, `editor`, `admin` ; `POST`, `PATCH /:id`, `PATCH /:id/status` (publier, dépublier, archiver) : `editor`, `admin` (note 1) ; traductions : comme `/admin/pages` ; pas de suppression (note 2, route retirée en M7) |
| `/admin/contact-messages` (M5) | `@Roles('admin')` sur chaque route (note 10) : `GET`, `GET /:id`, `PATCH /:id` (état et notes internes seulement, note 12 ; `handled_by` fixé par l'API), `DELETE /:id` (note 13) |
| `/admin/newsletter` (M8 : `GET`, `GET /export`, `POST /:id/unsubscribe`, `DELETE /:id`) | `@Roles('admin')` ; audit sans adresse |
| `/admin/users` (M7, à ajouter au § 16.2) | `@Roles('admin')` sur `GET`, `GET /:id`, `POST` (invitation, 10/min) et `PATCH /:id` (rôle, activation, nom ; jamais sur soi-même pour le rôle et l'activation, note 17) ; pas de `DELETE` (note 19) ; `GET /admin/me` pour son propre profil : tous rôles authentifiés, accessible avant la validation du code MFA |
| `/admin/me/mfa` (M7, « Mon compte », 23/12/2026) | Tous rôles authentifiés, **sur leur propre compte seulement** : `GET` (état de la clé TOTP, codes de secours restants) ; `POST /recovery-codes` (nouveau lot de 10 codes, session aal2 exigée) ; `POST /totp/rotate` (régénération de la clé, session aal2 exigée) ; `POST /recovery` (utilisation d'un code de secours, accessible avant la validation du code MFA, 5 essais par quart d'heure) |
| `/admin/audit-logs` (M7, à ajouter au § 16.2) | `@Roles('admin')`, `GET` seulement (lecture seule, notes 20 et 21) |
| Toutes les routes `/admin/*` (M7) | Administrateur : jeton `aal2` exigé (double authentification validée), sauf `GET /admin/me` et `POST /admin/me/mfa/recovery` ; testé sur chaque route par `backend/test/admin.e2e-spec.ts` |

## Tests d'accès refusé obligatoires

Pour chaque route admin, un test e2e vérifie au minimum :
- sans jeton → **401** ;
- jeton valide d'un compte `active = false` → **401** ;
- jeton d'un rôle non autorisé par cette matrice → **403** ;
- champ non autorisé dans le corps (ex. `role`, `status`) → **400** ;
- accès public à un contenu non publié → **404**.
