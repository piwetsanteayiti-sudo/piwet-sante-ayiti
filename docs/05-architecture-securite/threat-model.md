# Threat model — PIWÈT SANTE AYITI

**Version** 1.0 · décembre 2026 · branche `feature/M0-securite`
**Références** : OWASP Top 10 (2021), OWASP ASVS 4.0.3, cahier technique V2.0 (§ 11.2, 12.1, 15.4, 16, 17).
**Document lié** : [conception-uml-architecture-backend-securite.md](conception-uml-architecture-backend-securite.md), section « Analyse des menaces » (méthode STRIDE). Les identifiants STRIDE (S1, T3, I1…) de ce document sont repris dans la colonne « Menace » pour la traçabilité.

À relire à chaque ajout de surface d'attaque (nouvelle route, nouveau bucket, nouveau rôle, nouvelle intégration) et au moins une fois par an.

---

## 1. Périmètre

- **Inclus** : site public React, espace `/admin`, API NestJS `/api/v1`, Supabase (PostgreSQL, Auth, Storage, API REST PostgREST), fournisseur e-mail, dépôt Git et CI.
- **Exclu** : données de santé, dossiers patients, paiement (cahier § 17.4). Les ajouter imposerait une nouvelle analyse.
- **Principe d'architecture (§ 12.1)** : navigateur → React → API NestJS → Supabase. Le navigateur ne lit ni n'écrit aucune donnée métier directement dans Supabase. Seule l'authentification admin peut utiliser Supabase Auth depuis le navigateur, avec la clé publique (anon / publishable).

## 2. Actifs à protéger

| Actif | Emplacement | Propriété à protéger | Conséquence d'une compromission |
|---|---|---|---|
| Contenus non publiés (brouillons, révisions, archives) | Tables de contenu `status <> 'published'` et leurs traductions | Confidentialité, intégrité | Divulgation de travaux de recherche avant validation ; publication prématurée |
| Contenus publiés | Tables de contenu `status = 'published'`, PDF publics | Intégrité, disponibilité | Fausse information de santé publique au nom de l'institution |
| `contact_messages` | Table privée | Confidentialité | Fuite de données personnelles de partenaires (nom, e-mail, organisation, message) |
| `newsletter_subscribers` | Table privée | Confidentialité | Fuite de la liste d'abonnés (e-mails, consentement) |
| Comptes admin | Supabase Auth + `admin_profiles` | Confidentialité, intégrité | Prise de contrôle de la publication et des données personnelles |
| Fichiers `private-editorial` | Bucket Storage privé | Confidentialité | Divulgation de documents internes |
| Clé `service_role` Supabase | Variables d'environnement du backend | Confidentialité | Contournement total de la RLS : lecture et écriture de toute la base |
| Secret / émetteur JWT, identifiants SMTP | Variables d'environnement du backend | Confidentialité | Forge de jetons admin ; envoi d'e-mails au nom de l'institution |
| `audit_logs` | Table privée, en ajout seul | Intégrité | Perte de la preuve de « qui a fait quoi » |

## 3. Surfaces d'attaque

| Surface | Entrées non fiables | Accès | Contrôles attendus |
|---|---|---|---|
| Site public (React) | Paramètres d'URL, `locale`, slug, contenus affichés | Anonyme | Échappement React, CSP, aucune clé privilégiée dans le bundle. **M3** : filtres du catalogue lus dans l'URL (`?category=&year=&q=&page=`) et validés avant envoi (valeur invalide ignorée) ; `q` réaffiché seulement comme valeur du champ de recherche (échappé par React) ; URL de couverture et de PDF acceptées en `https` seulement (`safeFileUrl`), PDF et DOI ouverts dans un nouvel onglet avec `rel="noopener noreferrer"` ; DOI vérifié par expression régulière et encodé dans le lien `https://doi.org/…`. À prévoir au déploiement : la CSP du site devra autoriser `img-src` sur le domaine Supabase Storage du projet [M08, M19] |
| `POST /contact` | Nom, e-mail, organisation, objet, message, langue | Anonyme | DTO strict, longueur max, honeypot, rate limit 5/min/IP, aucune donnée de santé. **M5** : textes rognés puis validés (nom 2–150, organisation 2–200, message 20–3 000 caractères, e-mail ≤ 254 avec domaine), caractères de contrôle refusés (retours à la ligne permis dans le message seulement), `subject` et `locale` en listes fermées ; tout autre champ (`status`, `handledBy`, `internalNotes`, champ médical…) → 400 ; `@Throttle` 5 envois/min/IP, envois refusés compris (429) ; champ piège `website` : même réponse 201, rien enregistré ; réponse limitée à une référence courte `C-XXXXXXXX` ; insertion dans `private.contact_messages` par `service_role`, aucune adresse IP enregistrée ; contraintes SQL identiques au DTO (seconde barrière) ; 5xx génériques ; corps jamais journalisé [M10, M17, M22] |
| `POST /newsletter/subscriptions` | E-mail, consentement | Anonyme | DTO strict, rate limit, double confirmation, réponse identique que l'e-mail existe ou non |
| `GET /search` et listes filtrées | `q`, `category`, `year`, `page`, `limit`, `locale` | Anonyme | DTO strict, `q` ≤ 100 caractères, `limit` plafonné, requêtes paramétrées, rate limit |
| `GET` publics (`/pages/:slug`, `/publications/:slug`…) | Slug, locale | Anonyme | Filtre `status = 'published'` côté API et RLS |
| `GET /site-settings`, `GET /navigation` (M0) | `locale` | Anonyme | DTO (`locale` ∈ ht/fr/es/en, tout autre paramètre → 400) ; colonnes explicites ; filtres `visible` / `status = 'published'` côté API ; URL sociales `https` seulement |
| `GET /pages/:slug`, `GET /about`, `GET /founder` (M1) | `slug`, `locale` | Anonyme | DTO (slug par regex ≤ 80 caractères, `locale` ∈ ht/fr/es/en, tout autre paramètre → 400) ; filtres `status = 'published'` **et** `published_at <= now()` dans le service ; colonnes explicites, ni `id` ni statut renvoyés ; 404 identique pour un contenu absent, en brouillon ou à publication future ; organe de gouvernance omis si son parent n'est pas publié |
| `GET /expertise`, `GET /expertise/:slug`, `GET /services`, `GET /services/:slug` (M2) | `slug`, `locale` | Anonyme | Mêmes contrôles que M1 : DTO (slug par regex ≤ 80 caractères, `locale` ∈ ht/fr/es/en, tout autre paramètre → 400) ; filtres `status = 'published'` **et** `published_at <= now()` dans le service ; colonnes explicites (ni `id`, ni statut, ni `image_id`) ; 404 identique pour un élément absent, en brouillon ou à publication future ; ordre éditorial `sort_order` ; icône renvoyée comme clé d'une liste fermée, jamais comme SVG ou URL [M07] |
| `GET /publications`, `GET /publications/:slug` (M3) | `q`, `category`, `year`, `page`, `limit`, `locale`, `slug` | Anonyme | DTO (`category` dans la liste fermée des 5 types, `year` entier 1900–2100, `q` ≤ 100 caractères, `page` ≤ 1000, `limit` ≤ 50, autre paramètre → 400) ; recherche par la fonction `search_publications` à paramètres typés, motif `LIKE` échappé, aucune concaténation [M06] ; fonction exécutable par `service_role` seulement ; filtres `status = 'published'` **et** `published_at <= now()` dans la fonction **et** dans la relecture du service ; colonnes explicites (ni `id`, ni statut, ni `owner_id`, ni chemin de stockage) ; fichiers liés seulement s'ils sont dans un bucket public [M15] ; 404 identique pour une publication absente, en brouillon ou à venir ; `@Throttle` 30 requêtes/min/IP sur la liste |
| `GET /partnerships` (M5) | `locale` | Anonyme | DTO (`locale` ∈ ht/fr/es/en, autre paramètre → 400) ; types et axes filtrés `status = 'published'` **et** `published_at <= now()` dans le service ; colonnes explicites (ni `id`, ni statut) ; icônes en clés de listes fermées ; descriptions en texte brut, affichées échappées par React ; aucune route de détail |
| `GET /health` (M0, public par décision du 21/12/2026) | Aucune | Anonyme | Réponse minimale `{status:'ok'}` : ni version, ni état de la base, ni environnement ; limite de débit globale |
| Espace `/admin` (React) | Formulaires, texte riche, fichiers | Personnel authentifié | Garde de navigation (confort seulement) ; la sécurité réelle est côté API |
| API `/api/v1/admin/*` (dont `GET /admin/me`, M0) | Corps JSON, id en paramètre, jeton | JWT Supabase + rôle | Guard JWT global (signature JWKS, émetteur, audience, expiration), profil et `is_active` relus en base, RolesGuard avec refus par défaut, contrôle par id, DTO, audit |
| `/api/v1/admin/pages`, `/admin/about`, `/admin/founder` (M1) | Corps JSON (texte riche dans `body` et `biography`), `:id` UUID, `:locale` | Traducteur, Éditeur, Administrateur selon la matrice | `@Roles` par route ; changement de statut sur une route séparée (`PATCH …/status`) ; `status`, `published_at`, `owner_id`… refusés (400) dans les autres corps ; texte de référence FR non modifiable par le Traducteur ; archivage des valeurs et organes et publication du fondateur réservés à l'Administrateur ; texte riche assaini par `sanitize-html` à l'enregistrement [M07] ; URL de profil `https` seulement [M08] ; publication refusée sans traduction FR ; contrôle des cycles de la hiérarchie de gouvernance ; chaque écriture inscrite dans `audit_logs` sans contenu ; listes plafonnées à 50 |
| `/api/v1/admin/expertise`, `/admin/services` (M2) | Corps JSON (texte riche dans `description`), `:id` UUID, `:locale` | Traducteur, Éditeur, Administrateur selon la matrice | Comme M1 : `@Roles` par route ; création réservée à l'Administrateur (listes fermées) ; archivage réservé à l'Administrateur ; route de statut séparée ; `status`, `published_at`, `imageId`, `owner_id`… refusés (400) ; icône limitée à la liste fermée du catalogue ; texte de référence FR non modifiable par le Traducteur ; description détaillée assainie par `sanitize-html` [M07] ; publication refusée sans traduction FR ; écritures inscrites dans `audit_logs` sans contenu ; listes plafonnées à 50 |
| `/api/v1/admin/publications` (M3) | Corps JSON (texte riche dans `description`, `doi`, `keywords`, `coverId`, `pdfId`), `:id` UUID, `:locale` | Traducteur, Éditeur, Administrateur selon la matrice | `@Roles` par route ; **publier et dépublier réservés à l'Administrateur** (contrôle dans le service selon le statut courant) [M21] ; archivage par l'Éditeur ; route de statut séparée ; `status`, `published_at`, `owner_id`… refusés (400) ; `type` en liste fermée, DOI par expression régulière ; média lié vérifié (existe et a le bon type, sinon 409) ; fichiers d'une publication en ligne non modifiables (409) ; publication refusée sans PDF ni traduction FR (409), contrôlée aussi par un trigger SQL ; description assainie par `sanitize-html` [M07] ; écritures et déplacements de fichiers inscrits dans `audit_logs` ; listes plafonnées à 50 ; pas de suppression |
| `/api/v1/admin/partnerships/types`, `/admin/partnerships/axes` (M5) | Corps JSON (`slug`, `icon`, `sortOrder`, libellé et description en texte brut), `:id` UUID, `:locale` | Traducteur, Éditeur, Administrateur selon la matrice | `@Roles` par route ; création, modification, publication et archivage : Éditeur et Administrateur (note 1) ; route de statut séparée ; `status`, `published_at`, `id`… refusés (400) ; icône limitée à la liste fermée de chaque catalogue ; texte de référence FR non modifiable par le Traducteur ; publication refusée sans traduction FR (409) ; **suppression** : Administrateur seul, et seulement un élément jamais publié (409 sinon : archiver, note 2) ; écritures inscrites dans `audit_logs` sans contenu ; listes plafonnées à 50 |
| `/api/v1/admin/contact-messages` (M5) | `:id` UUID, `status`, `internalNotes`, `page`, `limit`, `status` (filtre) | **Administrateur seul** (note 10) | `@Roles('admin')` sur chaque route ; Éditeur et Traducteur → 403 ; lecture dans le schéma `private`, colonnes explicites, liste sans le texte du message ; modification limitée à l'état (liste fermée) et aux notes internes ≤ 2 000 caractères (note 12) : contenu du visiteur, `handledBy`, `handledAt` → 400 ; `handled_by` et `handled_at` fixés par l'API au passage à « traité » ; suppression sur demande de la personne (note 13) ; audit `contact_message.status_change`, `contact_message.update`, `contact_message.delete` sans contenu ni e-mail ; listes plafonnées à 50 ; pas d'export (M25 sans objet en M5) [M02, M17] |
| Upload médias / PDF (`/admin/media`, M3) | Fichier (multipart), nom d'origine, type MIME déclaré, `altText` | Lecture : Traducteur, Éditeur, Administrateur ; dépôt et texte alternatif : Éditeur, Administrateur ; suppression : Administrateur | Rôle vérifié **avant** la lecture du fichier ; fichier lu en mémoire (jamais écrit sur le disque), un seul fichier, 20 Mo au plus (413) ; type MIME déclaré, extension et signature doivent concorder (415) ; liste blanche WebP, JPEG, PNG, PDF, **SVG refusés** ; images ≤ 5 Mo ; PDF avec script, lancement de programme ou fichier joint refusé (400) ; chemin régénéré `<dossier>/<uuid>.<ext>` ; nom d'origine nettoyé, jamais utilisé comme chemin ; dépôt dans `private-editorial` ; fichier retiré si la fiche échoue ; aperçu par URL signée de 5 min ; `owner_id` et chemin jamais renvoyés ; suppression refusée si le média est relié à un contenu (409) [M14, M15] |
| Buckets Storage (créés par 0006) | URL de fichier | `public-site-media` et `public-publications` publics en lecture ; `private-editorial` privé | Écriture par l'API seule (`service_role`) ; limites de taille et types par bucket ; un fichier ne passe en bucket public qu'à la publication de son contenu, et revient dans le bucket privé à la dépublication ou à l'archivage sauf s'il sert encore à un autre contenu publié ; contrainte SQL bucket/type ; vérification 8 de `99_verifications.sql` (fichier public non relié à une publication publiée) ; URL signées de 5 min pour `private-editorial` |
| API REST Supabase (PostgREST) `/rest/v1/*` | Requêtes directes avec la clé anon (publique par conception) | Quiconque connaît l'URL du projet | RLS sur 100 % des tables, `REVOKE` sur les tables privées ; schéma `private` exposé à PostgREST pour l'API (service_role) mais **sans droit USAGE** pour `anon` et `authenticated` (migration 0001, vérifié par `99_verifications.sql`) |
| Supabase Auth `/auth/v1/*` | Identifiants, jetons | Public | Inscriptions désactivées, limites de tentatives, MFA |
| API de démonstration locale (`npm run dev:demo`, `frontend/scripts/dev-demo.mjs`) | `locale`, slug | Poste du développeur seulement | Outil de développement, jamais déployé : écoute sur `127.0.0.1` uniquement ; base PGlite en mémoire construite à partir des migrations (aucune clé, aucun `.env`, aucune connexion à Supabase) ; routes `GET` publiques seulement (autre méthode → 405) ; mêmes filtres que l'API (`status = 'published'`, `published_at <= now()`), même validation (`locale`, slug ≤ 80, autre paramètre → 400) ; requêtes paramétrées ; CORS limité à `http://localhost` et `http://127.0.0.1` ; erreurs 5xx génériques [M20 pour la dépendance `@electric-sql/pglite`, de développement seulement] |
| Dépôt Git / CI | Code, dépendances, secrets de déploiement | Équipe | Branche protégée, revue, `npm audit`, Dependabot, scan des secrets |

## 4. Échelle de risque

Probabilité (P) et impact (I) notés de 1 (faible) à 3 (élevé). **Risque = P × I** :

| Score | Niveau |
|---|---|
| 9 | **Critique** |
| 6 | **Élevé** |
| 3 – 4 | Moyen |
| 1 – 2 | Faible |

Le niveau est évalué **avant** contre-mesures, pour dire où l'effort doit porter en priorité.

## 5. Menaces, risques et mesures

| ID | Menace | Catégorie OWASP 2021 | Composant visé | Risque | P | I | Mesure préventive | Où dans le code |
|---|---|---|---|---|---|---|---|---|
| M01 | **Brute force / bourrage d'identifiants** sur la connexion admin (STRIDE S1) | A07 Identification and Authentication Failures | Supabase Auth | **Critique** | 3 | 3 | Limites de tentatives de Supabase Auth ; mot de passe ≥ 12 caractères ; protection contre les mots de passe divulgués (si offerte par le plan) ; MFA TOTP ; un compte nominatif par personne | Config. Supabase Auth (tableau de bord / `supabase/config.jsonc` → `auth`) ; `docs/05-architecture-securite/politique-securite.md` |
| M02 | **Contournement de NestJS via l'API REST Supabase** avec la clé anon publique : lecture de `contact_messages`, écriture dans les contenus (STRIDE T3, I1) | A01 Broken Access Control · A05 Security Misconfiguration | PostgREST, PostgreSQL | **Élevé** | 2 | 3 | RLS activée sur toutes les tables ; aucune policy d'écriture pour `anon` / `authenticated` ; aucune lecture anonyme des tables privées ; `REVOKE ALL` sur les tables privées ; tables confidentielles dans un schéma `private` sans aucun droit pour `anon` / `authenticated` (décision du 20/12/2026) ; test CI qui échoue si une table n'a pas la RLS | `supabase/policies/rls/*.sql` ; `supabase/migrations/` ; workflow CI |
| M03 | **Broken Access Control vertical** : un Éditeur ou Traducteur publie, gère les rôles ou les paramètres (STRIDE E1) | A01 Broken Access Control | API `/admin/*` | **Élevé** | 2 | 3 | Guard JWT **global** (refus par défaut) + `@Public()` explicite ; `RolesGuard` sur chaque route admin ; rôle et statut `active` **lus en base** (`admin_profiles`) à chaque requête, jamais déduits du jeton ni du frontend ; matrice de permissions | `backend/src/auth/guards/` (à créer) ; `backend/src/auth/decorators/` (à créer) ; `auth-rbac/matrice-permissions.md` |
| M04 | **IDOR** : accès par id à un brouillon, un message ou un fichier privé sans droit sur cette ressource ; les UUID non devinables ne suffisent pas (STRIDE I3) | A01 Broken Access Control | API `GET/PATCH /admin/*/:id`, `GET /publications/:slug`, génération d'URL signées | **Élevé** | 2 | 3 | Chaque accès par id vérifie **le rôle et le statut** de la ressource ; routes publiques filtrées `status = 'published'` ; URL signées générées seulement après contrôle du droit sur le `media_assets` ; 404 (et non 403) sur une ressource non publiée côté public | Services de chaque module `backend/src/modules/*/` ; `backend/src/modules/media/` |
| M05 | **Affectation massive** : champs non prévus dans le corps (`role`, `status`, `owner_id`, `handled_by`) (STRIDE E1) | A04 Insecure Design | API (toutes routes d'écriture) | **Élevé** | 2 | 3 | `ValidationPipe` global avec `whitelist: true` **et** `forbidNonWhitelisted: true` ; un DTO par route ; DTO de changement de statut séparé et réservé aux rôles autorisés | `backend/src/main.ts` ; `backend/src/modules/*/dto/` |
| M06 | **Injection SQL** via `q`, filtres, slug ou fonctions SQL de recherche | A03 Injection | API → PostgreSQL | **Élevé** | 2 | 3 | Requêtes uniquement via le constructeur paramétré de `supabase-js` ; **aucune concaténation SQL** ; aucune donnée utilisateur interpolée dans les chaînes de filtre PostgREST (`.or()`, `.filter()`) ; fonctions SQL (RPC) avec paramètres typés, pas d'`EXECUTE` dynamique sur entrée utilisateur ; recherche via `websearch_to_tsquery` / `plainto_tsquery` ; DTO : `category` en enum, `year` entier borné, slug par regex. **M3** : `search_publications` (SQL, `search_path` vide) reçoit `q` comme paramètre typé, échappe `\`, `%` et `_` avant le `LIKE ... ESCAPE`, plafonne `limit` à 50 ; exécution révoquée pour `anon` et `authenticated` (vérification 9) ; test e2e d'une saisie piégée | Repositories `backend/src/modules/*/` ; `backend/src/modules/search/` ; `backend/src/modules/publications/publications.service.ts` ; fonctions dans `supabase/migrations/` (0006) |
| M07 | **XSS stocké** via le texte riche des contenus, un nom de fichier ou un SVG (STRIDE T2) | A03 Injection | Éditeurs admin → pages publiques | **Élevé** | 2 | 3 | Côté NestJS : `sanitize-html` avec liste blanche de balises à l'enregistrement ; côté React : échappement par défaut, **aucun `dangerouslySetInnerHTML` sans DOMPurify** ; CSP stricte via helmet ; SVG interdits à l'upload | `backend/src/common/sanitize.ts` (M1) ; composant React de rendu du texte riche dans `frontend/src/components/` |
| M08 | **XSS réfléchi / DOM** et liens `javascript:` (paramètre `q` affiché, URL de réseaux sociaux ou de profil saisies par un admin) | A03 Injection | React | Moyen | 1 | 3 | Échappement React ; URL validées côté API (`@IsUrl({ protocols: ['https'] })`) et côté rendu (seuls `http`/`https` acceptés dans `href`) ; CSP | DTO `site-settings`, `social-links`, `founder` ; `frontend/src/components/` |
| M09 | **CSRF** sur les actions admin | A01 Broken Access Control | API `/admin/*` | Moyen | 1 | 3 | Jeton transmis dans l'en-tête `Authorization: Bearer` (pas de cookie de session) ; CORS limité aux origines connues, sans `credentials` tant qu'aucun cookie n'est utilisé ; si des cookies sont introduits : `SameSite=Strict`, `Secure`, `HttpOnly` + jeton CSRF | `backend/src/main.ts` (CORS) ; `frontend/src/services/api/` (client axios) |
| M10 | **Spam et abus** du formulaire de contact, de l'infolettre et de la recherche (STRIDE D1, D2) | A04 Insecure Design | `POST /contact`, `POST /newsletter/subscriptions`, `GET /search` | **Élevé** | 3 | 2 | `@nestjs/throttler` par route (ex. contact et newsletter 5/min/IP, recherche 30/min/IP) en plus de la limite globale ; honeypot ; captcha activable ; double confirmation infolettre ; plafond quotidien de notifications ; `q` ≤ 100 caractères ; `limit` ≤ 50 ; `statement_timeout` côté base. **M5** : `POST /contact` limité à 5 envois/min/IP (`@Throttle`, envois refusés compris), champ piège, aucune notification e-mail envoyée (donc aucun envoi massif possible) ; captcha non activé (à décider si le spam persiste). Limite connue : le compteur est en mémoire, par instance ; derrière un proxy, `trust proxy` doit être réglé au déploiement pour compter la vraie adresse IP | `backend/src/app.module.ts` (limite globale, déjà active) ; contrôleurs `contact`, `newsletter`, `search` |
| M11 | **Fuite de secrets** : clé `service_role`, JWT ou SMTP dans le bundle React, dans Git, dans les logs ou dans un message d'erreur (STRIDE I2) | A07 Identification and Authentication Failures (identifiants codés en dur) · A05 | Frontend, Git, logs, CI | **Élevé** | 2 | 3 | Secrets uniquement dans les variables d'environnement du backend ; seules les variables `VITE_*` non sensibles côté frontend ; `.env*` ignorés par Git (sauf `.env.example`) ; scan des secrets (gitleaks ou équivalent) en CI ; procédure de rotation | `backend/.env.example` ; `frontend/.env.example` ; `.gitignore` ; workflow CI |
| M12 | **Sessions trop longues ou non révocables**, vol de jeton par XSS (STRIDE I4) | A07 Identification and Authentication Failures | Navigateur admin, Supabase Auth | **Élevé** | 2 | 3 | Jeton d'accès court (1 h max) ; rotation du jeton de rafraîchissement ; déconnexion après inactivité sur `/admin` ; désactivation de compte (`admin_profiles.is_active = false`) prise en compte à la requête suivante | Config. Supabase Auth ; `backend/src/auth/` ; `frontend/src/features/` (admin) |
| M13 | **Inscription libre** sur Supabase Auth ou compte d'un ancien membre encore actif (STRIDE E2) | A07 Identification and Authentication Failures | Supabase Auth, `admin_profiles` | **Élevé** | 2 | 3 | Inscriptions publiques désactivées ; comptes créés sur invitation de l'Administrateur ; tout jeton sans `admin_profiles.is_active = true` est refusé ; revue trimestrielle des comptes | `supabase/config.jsonc` (`auth.enable_signup`) ; `backend/src/auth/` |
| M14 | **Upload malveillant** : SVG avec script, polyglotte, faux PDF, fichier énorme, nom de fichier avec traversée de chemin (STRIDE T2, T5) | A04 Insecure Design | `/admin/media`, Storage | **Élevé** | 2 | 3 | Vérification **type MIME + extension + signature (octets magiques)** ; liste blanche : `image/webp`, `image/jpeg`, `image/png`, `application/pdf` ; taille max (images 5 Mo, PDF 20 Mo) ; nom de fichier régénéré (UUID) ; dépôt dans `private-editorial` par défaut ; servi avec `X-Content-Type-Options: nosniff`. **M3** : les trois contrôles doivent concorder (415 sinon) ; limite multer 20 Mo avant analyse (413), un seul fichier ; PDF contenant `/JavaScript`, `/JS`, `/Launch`, `/EmbeddedFile`, `/RichMedia` ou `/XFA` refusé, noms échappés compris (limite connue : un dictionnaire placé dans un flux d'objets compressé n'est pas analysé) ; nom d'origine nettoyé ; contraintes SQL chemin, type, extension et taille sur `media_assets` | `backend/src/modules/media/` (`file-signature.ts`, `media.service.ts`) ; `supabase/migrations/0006_publications_medias.sql` ; tests `file-signature.spec.ts` et `test/publications-media.e2e-spec.ts` |
| M15 | **Exposition d'un fichier non publié** : PDF laissé dans un bucket public ou URL signée trop longue | A01 Broken Access Control | Buckets Storage | Moyen | 2 | 2 | Trois buckets (§ 15.4) ; `private-editorial` privé ; déplacement vers `public-publications` seulement à la publication ; URL signées courtes (ex. 5 min). **M3** : déplacement des fichiers à la publication par l'Administrateur, compensé en cas d'échec ; retour dans `private-editorial` à la dépublication et à l'archivage ; trigger SQL refusant une publication dont le PDF ou la couverture est privé ; l'API publique ne lie un fichier que s'il est dans un bucket public ; URL signées de 300 s ; vérification 8 de `99_verifications.sql` | `backend/src/modules/media/` ; `backend/src/modules/publications/admin-publications.service.ts` ; `supabase/migrations/0006_publications_medias.sql` |
| M16 | **Fuite de données** dans les réponses : champs internes (`internal_notes`, `owner_id`, e-mails d'admin), traces techniques, SQL | A01 Broken Access Control · A05 | API | Moyen | 2 | 2 | Minimisation : DTO de réponse ou sélection explicite des colonnes (jamais `select('*')` vers le public) ; filtre d'exception global avec réponses génériques ; en-tête `X-Powered-By` supprimé (helmet) | `backend/src/common/filters/` (à créer) ; services des modules |
| M17 | **Données personnelles dans les logs** (contenu des messages, e-mails, jetons) | A09 Security Logging and Monitoring Failures | Logs NestJS, hébergeur | Moyen | 2 | 2 | Logs sans corps de requête ni contenu des messages ; e-mails masqués ; jamais d'en-tête `Authorization` journalisé. **M5** : `ContactService` et l'administration des messages ne journalisent rien ; l'audit ne contient que l'identifiant, les noms de champs et les états (test e2e) | `backend/src/common/` (logger, intercepteurs) |
| M18 | **Absence de traçabilité** des actions admin : un éditeur nie avoir publié ou supprimé (STRIDE R1) | A09 Security Logging and Monitoring Failures | `audit_logs` | Moyen | 2 | 2 | `audit_logs` (utilisateur, action, ressource, horodatage, métadonnées minimales) sur publication, archivage, suppression, changement de rôle, connexion ; table en ajout seul | `backend/src/modules/audit/` ; `supabase/policies/rls/` |
| M19 | **Mauvaise configuration** : pas de helmet / CSP, CORS trop large, HTTP en production, variables d'environnement non validées, documentation d'API exposée en production | A05 Security Misconfiguration | Backend, hébergement | Moyen | 2 | 2 | helmet (CSP, HSTS, nosniff, frameguard) ; CORS limité à `CORS_ORIGINS` ; HTTPS obligatoire en production ; validation des variables au démarrage (schéma `ConfigModule`, refus de démarrer si une variable manque) ; Swagger désactivé en production | `backend/src/main.ts` ; `backend/src/config/` (à créer) |
| M20 | **Dépendances vulnérables** ou paquet npm compromis (STRIDE T4) | A06 Vulnerable and Outdated Components · A08 Software and Data Integrity Failures | `package-lock.json`, CI | **Élevé** | 2 | 3 | Fichiers de verrouillage versionnés ; `npm ci` en CI ; `npm audit --audit-level=high` bloquant ; Dependabot ; nombre de dépendances limité | `.github/workflows/` ; `.github/dependabot.yml` |
| M21 | **Contenu de santé falsifié publié** via un compte volé ou malveillant (STRIDE T1) | A04 Insecure Design | Workflow éditorial | **Élevé** | 2 | 3 | Publication réservée aux rôles autorisés (matrice) ; état `review` (à décider) ; audit ; historique des versions. **M3** : publier et dépublier une publication réservés à l'Administrateur (403 pour l'Éditeur, testé) ; statut, publication et déplacements de fichiers inscrits dans `audit_logs` | `backend/src/modules/*/` ; `auth-rbac/matrice-permissions.md` |
| M22 | **Collecte de données de santé** via le formulaire de contact (§ 17.4) | A04 Insecure Design | `POST /contact`, `contact_messages` | Moyen | 2 | 2 | Aucun champ médical ; mention visible sous le formulaire ; durée de conservation définie et purge planifiée. **M5** : DTO sans champ médical et refus de tout champ inconnu ; objet en liste fermée ; vérification 11 de `99_verifications.sql` (aucune colonne évoquant la santé ou l'adresse IP) ; fonction `private.purge_contact_messages(24)` (exécutable par `service_role` seulement), **planification à mettre en place au déploiement** ; mention sous le formulaire livrée avec les pages (sous-étape 3) | Formulaire `frontend/src/pages/` ; `backend/src/modules/contact/` |
| M23 | **Déni de service applicatif** : pagination sans plafond, recherches coûteuses (STRIDE D2, D3) | A04 Insecure Design | API, PostgreSQL | Moyen | 2 | 2 | `limit` plafonné (50) ; `q` ≤ 100 caractères ; index plein texte ; cache ; `statement_timeout` | DTO de pagination partagé `backend/src/common/dto/` (à créer) |
| M24 | **Intégrité de la chaîne de déploiement** : code non relu fusionné, secrets CI trop larges (STRIDE E4) | A08 Software and Data Integrity Failures | GitHub, CI | Moyen | 1 | 3 | Branches `main` et `develop` protégées, revue obligatoire ; modèle de PR avec checklist sécurité ; secrets par environnement ; MFA GitHub | `.github/pull_request_template.md` ; réglages du dépôt GitHub |
| M25 | **Injection de formule** lors d'un export CSV des messages (STRIDE I7) | A03 Injection | Export admin | Faible | 1 | 2 | Préfixer par `'` les cellules commençant par `=`, `+`, `-`, `@` | `backend/src/modules/contact/` (export, si développé) |
| M26 | **SSRF** si une future fonction importe un fichier depuis une URL | A10 Server-Side Request Forgery | API (non prévu à ce jour) | Faible | 1 | 2 | Aucune récupération d'URL arbitraire côté serveur ; si ajoutée : liste blanche de domaines, refus des IP privées | — (à réévaluer si la fonction apparaît) |

### Couverture OWASP Top 10 (2021)

| Catégorie | Menaces |
|---|---|
| A01 Broken Access Control | M02, M03, M04, M09, M15, M16 |
| A02 Cryptographic Failures | Couvert par HTTPS obligatoire (M19) et le chiffrement géré par Supabase ; aucun chiffrement applicatif prévu |
| A03 Injection | M06, M07, M08, M25 |
| A04 Insecure Design | M05, M10, M14, M21, M22, M23 |
| A05 Security Misconfiguration | M02, M11, M16, M19 |
| A06 Vulnerable and Outdated Components | M20 |
| A07 Identification and Authentication Failures | M01, M11, M12, M13 |
| A08 Software and Data Integrity Failures | M20, M24 |
| A09 Security Logging and Monitoring Failures | M17, M18 |
| A10 Server-Side Request Forgery | M26 |

## 6. Écarts constatés dans le code actuel (socle, commit `d9289a5`)

À corriger dans la phase d'implémentation de M0, après validation des phases 1 à 3 :

| Écart | Menace | Fichier |
|---|---|---|
| ~~`ValidationPipe` sans `forbidNonWhitelisted: true`~~ — **corrigé en M0** | M05 | `backend/src/app.setup.ts` |
| ~~CORS avec `credentials: true`~~ — **corrigé en M0** (`credentials: false`, origines validées, `*` refusé) | M09 | `backend/src/app.setup.ts` |
| ~~helmet non installé~~ — **corrigé en M0** (helmet actif, `X-Powered-By` retiré) | M07, M16, M19 | `backend/src/app.setup.ts` |
| Limite globale de 100 req/min/IP, mais aucune limite renforcée sur contact, newsletter et recherche — **contact : corrigé en M5** (5/min/IP) ; catalogue des publications : 30/min/IP (M3) ; newsletter et recherche : à faire en M8 et M6 | M10 | `backend/src/app.module.ts` |
| ~~Aucun guard JWT global ni `RolesGuard`~~ — **corrigé en M0** (AuthGuard et RolesGuard globaux, refus par défaut) | M03 | `backend/src/auth/` |
| ~~Aucun filtre d'exception global~~ — **corrigé en M0** (5xx génériques avec `requestId`) | M16 | `backend/src/common/` |
| ~~Variables d'environnement non validées au démarrage~~ — **corrigé en M0** | M19 | `backend/src/config/` |
| ~~`npm audit` backend : 7 vulnérabilités (2 élevées) dans `undici`, via `@nestjs/mau`~~ — **corrigé le 20/12/2026** (`@nestjs/mau` retiré) ; restent 2 alertes faibles (`minimatch` via `@nestjs/cli`), suivies par Dependabot | M20 | `backend/package.json` |
| ~~Inscriptions Supabase Auth~~ — **corrigé en M0** en local (`enable_signup: false`, mots de passe de 12 caractères) ; **à reproduire sur le projet hébergé** | M13 | `supabase/config.jsonc` |

## 7. Synthèse des risques

**Critique (1)**
- M01 — Brute force / bourrage d'identifiants sur la connexion admin

**Élevé (13)**
- M02 — Contournement de NestJS via l'API REST Supabase (clé anon)
- M03 — Broken Access Control vertical (escalade de rôle)
- M04 — IDOR sur les ressources accédées par id
- M05 — Affectation massive de champs protégés
- M06 — Injection SQL
- M07 — XSS stocké (texte riche, fichiers)
- M10 — Spam et abus des formulaires publics et de la recherche
- M11 — Fuite de secrets (`service_role`, JWT, SMTP)
- M12 — Sessions trop longues ou non révocables
- M13 — Inscription libre ou compte d'ancien membre actif
- M14 — Upload malveillant
- M20 — Dépendances vulnérables / chaîne d'approvisionnement
- M21 — Contenu de santé falsifié publié

**Moyen (10)**
- M08 — XSS réfléchi / liens `javascript:`
- M09 — CSRF
- M15 — Exposition d'un fichier non publié
- M16 — Fuite de données dans les réponses
- M17 — Données personnelles dans les logs
- M18 — Absence de traçabilité
- M19 — Mauvaise configuration
- M22 — Collecte de données de santé
- M23 — Déni de service applicatif
- M24 — Intégrité de la chaîne de déploiement

**Faible (2)**
- M25 — Injection de formule CSV
- M26 — SSRF (fonction non prévue)
