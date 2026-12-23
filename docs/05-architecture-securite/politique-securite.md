# Politique de sécurité — PIWÈT SANTE AYITI

**Version** 1.0 · décembre 2026 · branche `feature/M0-securite`
**Références** : cahier technique V2.0 (§ 11.2, 12.1, 14.2, 15, 16, 17), OWASP ASVS 4.0.3, [threat-model.md](threat-model.md).
**Portée** : application React, API NestJS, projet Supabase (PostgreSQL, Auth, Storage), dépôt Git et CI.

Les décisions ouvertes ont été validées le 20 décembre 2026 (propositions par défaut retenues) ; elles sont récapitulées au § 12.

Les identifiants entre crochets (ex. [M01]) renvoient aux menaces du threat model.

---

## 1. Principes

1. **Refus par défaut** : tout accès non explicitement autorisé est refusé, côté API comme en base (RLS).
2. **Le serveur décide** : la sécurité ne repose jamais sur le masquage d'un menu ou d'un bouton dans React (§ 17.1).
3. **Défense en profondeur** : contrôle dans NestJS (guards, DTO) **et** dans PostgreSQL (RLS, contraintes), pour qu'un contournement de l'un soit arrêté par l'autre [M02].
4. **Minimisation** : on ne collecte, ne renvoie et ne journalise que ce qui est nécessaire.
5. **Secrets côté serveur uniquement** (§ 12.1) : aucune clé privilégiée dans le bundle React ni dans Git [M11].

## 2. Authentification

| Règle | Détail |
|---|---|
| Fournisseur | **Supabase Auth**, utilisé uniquement pour le personnel de l'administration. |
| Aucun compte public | Le site public ne propose ni inscription ni connexion. Les visiteurs sont anonymes. |
| Inscriptions désactivées | `enable_signup = false` dans Supabase Auth ; les comptes sont créés **sur invitation de l'Administrateur** [M13]. |
| Méthode de connexion | E-mail + mot de passe (+ MFA, § 3). Pas de connexion par fournisseur social. |
| Comptes nominatifs | Un compte par personne, sur une adresse individuelle. Aucun compte partagé ; l'adresse institutionnelle commune ne sert pas de compte admin. |
| Vérification du jeton par l'API | Chaque requête protégée porte `Authorization: Bearer <jeton d'accès Supabase>`. NestJS vérifie la **signature** (clés JWKS du projet), l'émetteur (`iss`), l'audience (`aud = authenticated`) et l'expiration (`exp`). |
| Profil obligatoire | Un jeton valide ne suffit pas : l'utilisateur doit avoir une ligne `admin_profiles` avec `is_active = true`. Sinon : **401**. |
| Clé utilisée par le frontend | Si la page de connexion appelle Supabase Auth depuis le navigateur, elle n'utilise que l'URL du projet et la **clé publique** (anon / publishable). Cette clé ne donne accès à aucune donnée métier grâce à la RLS (§ 7). La clé `service_role` reste exclusivement dans le backend. |

## 3. Mots de passe et MFA

| Règle | Détail |
|---|---|
| Stockage | Gérés et hachés par **Supabase Auth** (côté fournisseur). L'application ne stocke, ne transmet à un tiers ni ne **journalise** jamais un mot de passe. |
| Longueur minimale | **12 caractères** (réglage Supabase Auth `minimum_password_length`). Pas de règle de composition imposée ; les phrases de passe sont encouragées (ASVS V2.1). |
| Mots de passe divulgués | Activer la vérification des mots de passe compromis si le plan Supabase la propose (à vérifier sur le plan souscrit). |
| Tentatives de connexion | Limites de débit de Supabase Auth conservées ou abaissées ; aucune limite n'est désactivée [M01]. |
| Réinitialisation | Par e-mail via Supabase Auth, lien à usage unique et durée courte. Les réponses ne révèlent pas si l'adresse existe. |
| MFA | **TOTP obligatoire pour le rôle Administrateur** depuis M7 (décision du 21/12/2026 ; elle renforce celle du 20/12/2026, qui le recommandait seulement). L'API refuse les jetons de niveau `aal1` d'un Administrateur sur toutes les routes, sauf `GET /admin/me`. Recommandé, mais facultatif, pour l'Éditeur et le Traducteur. |

## 4. Rôles et autorisations

| Règle | Détail |
|---|---|
| Rôles | `admin` (Administrateur), `editor` (Éditeur), `translator` (Traducteur, optionnel). Le Visiteur est anonyme et n'a pas de rôle stocké. Droits détaillés : [auth-rbac/matrice-permissions.md](auth-rbac/matrice-permissions.md). |
| Stockage | Table `admin_profiles` (`user_id`, `role`, `is_active`). |
| Lecture | Le rôle est **lu côté serveur, en base, à chaque requête protégée**. Il n'est jamais déduit du frontend, d'un paramètre de requête, du corps, ni d'une revendication modifiable du jeton [M03, M05]. |
| Attribution | Seul l'Administrateur crée un compte, change un rôle ou désactive un compte. Un utilisateur ne peut pas modifier son propre rôle. Chaque changement est inscrit dans `audit_logs`. |
| Contrôle par ressource | Toute route qui reçoit un id vérifie le rôle **et** le statut de la ressource visée (brouillon, publié, archivé). Un UUID non devinable ne remplace pas ce contrôle [M04]. |
| Dernier Administrateur | L'API refuse de désactiver ou de rétrograder le dernier compte `admin` actif. |

## 5. Classification des données

Niveaux :
- **Public** : diffusable à tous, une fois publié.
- **Interne** : réservé au personnel habilité ; une divulgation est gênante sans toucher de données personnelles.
- **Confidentiel** : données personnelles ou d'administration ; une divulgation porte atteinte à des personnes ou à la sécurité.

### 5.1 Tables (§ 15.1)

| Table(s) | Niveau | Lecture anonyme | Lecture personnel | Conservation |
|---|---|---|---|---|
| `site_settings` | Public | Oui | Tous rôles | Illimitée |
| `social_links` | Public | Oui, si `visible` | Tous rôles | Illimitée |
| `navigation_items` (+ traductions) | Public si publié, sinon Interne | Si `status = 'published'` et `visible` | Tous rôles | Illimitée |
| `pages` / `page_translations` | Public si publié, sinon Interne | Si `status = 'published'` | Tous rôles | Illimitée (archivage au lieu de suppression) |
| `institution_values` / `value_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `governance_bodies` / `governance_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `expertise_domains` / `expertise_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `services` / `service_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `research_topics` / `research_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `publications` / `publication_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `news` / `news_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `partnership_types`, `partnership_axes` (+ traductions) | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `founder_profile` / `founder_translations` | Public si publié, sinon Interne | Si publié | Tous rôles | Illimitée |
| `media_assets` (métadonnées) | Interne | Non (les fichiers publics sont servis par Storage) | Éditeur, Administrateur ; Traducteur en lecture | Durée d'usage du fichier ; fichiers privés supprimés 90 jours après archivage |
| `contact_messages` | **Confidentiel** | **Jamais** | Administrateur (et Éditeur si décidé, § 12) | 24 mois, puis suppression ou anonymisation |
| `newsletter_subscribers` | **Confidentiel** | **Jamais** | Administrateur | Jusqu'au désabonnement + 30 jours ; inscription jamais confirmée : 7 jours après le dernier e-mail de confirmation (purge `private.purge_newsletter_subscribers`, M8) |
| `admin_profiles` | **Confidentiel** | **Jamais** | Administrateur ; chaque utilisateur lit sa propre ligne | Durée du compte (désactivé, jamais supprimé s'il a agi) |
| `audit_logs` | **Confidentiel** | **Jamais** | Administrateur, lecture seule | 12 mois |

Décision (20/12/2026) : `contact_messages`, `newsletter_subscribers`, `admin_profiles` et `audit_logs` sont placées dans un schéma `private` sur lequel `anon` et `authenticated` n'ont aucun droit (`USAGE` retiré), en plus de la RLS et des `REVOKE` par table [M02]. Si le backend y accède avec supabase-js, le schéma doit être ajouté aux schémas exposés de l'API ; l'absence de droits reste alors la protection (voir `supabase/policies/rls/02_donnees_confidentielles.sql`).

### 5.2 Buckets Storage (§ 15.4)

| Bucket | Niveau | Lecture | Écriture |
|---|---|---|---|
| `public-site-media` | Public | Publique | API uniquement (Éditeur, Administrateur) |
| `public-publications` | Public | Publique, uniquement pour les PDF de publications publiées | API uniquement, au moment de la publication |
| `private-editorial` | Interne | Aucune lecture directe ; URL signées de courte durée générées par l'API | API uniquement |

### 5.3 Secrets (hors base)

Clé `service_role`, émetteur / clés JWT, identifiants SMTP, jetons de déploiement : **Secret**. Ils sont stockés uniquement dans les variables d'environnement du backend et dans les secrets de la CI ; jamais dans Git, le frontend, les logs ou les messages d'erreur. Toute fuite entraîne une **rotation immédiate** (§ 10).

## 6. Sessions

| Règle | Valeur |
|---|---|
| Jeton d'accès | Durée courte : **1 heure** maximum (`jwt_expiry = 3600`). |
| Jeton de rafraîchissement | Rotation activée ; détection de réutilisation (révoque la famille de jetons). |
| Inactivité | Déconnexion automatique de `/admin` après **30 minutes** sans activité. |
| Stockage côté navigateur | Jetons gérés par le client Supabase Auth, dans **`sessionStorage`** (décision M7 : fermés avec l'onglet), jamais dans un cookie. Les liens d'invitation et de réinitialisation portent le jeton dans le fragment `#…` (jamais envoyé au serveur), effacé dès sa lecture. Si un cookie est introduit : `HttpOnly`, `Secure`, `SameSite=Strict` + jeton CSRF [M09]. Procédure et détails : [premier-administrateur.md](auth-rbac/premier-administrateur.md). |
| Révocation | Déconnexion de toutes les sessions d'un utilisateur via l'API d'administration Supabase (déconnexion globale ou blocage du compte). |
| Désactivation de compte | `admin_profiles.is_active = false` : effet **immédiat** sur l'API, car le profil est relu à chaque requête. Le compte Supabase Auth est ensuite bloqué. Le compte n'est jamais supprimé s'il a des entrées d'audit. |
| Départ d'un membre | Désactivation le jour même ; revue trimestrielle de tous les comptes et rôles. |

## 7. Accès à la base

- Le backend accède à Supabase avec la clé `service_role`, uniquement côté serveur. Cette clé ignore la RLS : **le contrôle d'accès applicatif (guards, filtres de statut) est donc obligatoire dans NestJS**.
- La RLS est la seconde barrière, contre un accès direct à l'API REST de Supabase avec la clé publique.
  - Activée sur **toutes** les tables.
  - Lecture anonyme seulement des contenus `published`.
  - Aucune écriture pour `anon` ni `authenticated`.
- Requêtes via le constructeur paramétré de `supabase-js`. Aucune concaténation SQL, aucune entrée utilisateur interpolée dans les filtres PostgREST [M06].
- Chaque nouvelle table est créée avec RLS activée et ses politiques **dans la même migration**.

## 8. Erreurs et journalisation

### 8.1 Réponses d'erreur

- **Filtre d'exception global** NestJS.
- Format unique : `{ "statusCode": 404, "error": "Not Found", "message": "Ressource introuvable", "requestId": "…" }`.
- Erreurs 5xx : message générique (« Une erreur est survenue »). La cause n'est écrite que dans les logs serveur, rattachée au `requestId`.
- Ne jamais renvoyer : trace d'exécution, requête SQL, message brut de PostgreSQL ou de Supabase, chemin de fichier, version de bibliothèque, secret [M16].
- Codes utilisés (§ 14.2) : 200, 201, 204, 400, 401, 403, 404, 409, 429, 500.
- Ressource non publiée demandée par le public : **404**, pour ne pas révéler son existence.

### 8.2 Journaux techniques

- Niveau réglé par `LOG_LEVEL`. Chaque ligne porte le `requestId`, la route, le code de statut et la durée.
- **Interdits dans les logs** : mots de passe, jetons (en-tête `Authorization`), clés, corps des requêtes contact et newsletter, contenu des messages [M17].
- Adresses e-mail masquées (ex. `j***@exemple.org`) lorsqu'elles sont nécessaires au diagnostic.

### 8.3 Journal d'audit (`audit_logs`)

| Champ | Contenu |
|---|---|
| `actor_id` | Profil admin qui agit |
| `action` | Ex. `publication.publish`, `news.archive`, `user.role_change`, `user.deactivate`, `media.delete`, `contact_message.status_change`, `settings.update`, `auth.login` |
| `resource` / `resource_id` | Type et identifiant de la ressource |
| `created_at` | Horodatage serveur (UTC) |
| `metadata` | Minimal : ancien et nouveau statut ou rôle. **Jamais** le contenu d'un message ni de donnée personnelle |

Actions inscrites depuis M1 (contenus institutionnels) : `<ressource>.create`, `<ressource>.update` (métadonnées : noms des champs modifiés), `<ressource>.translate` (langue et noms des champs), `<ressource>.status` (ancien et nouveau statut), pour `pages`, `institution_values`, `governance_bodies` et `founder_profile` ; depuis M2, `expertise` (domaines) et `services`, avec les mêmes actions ; depuis M3, `publications` (mêmes actions) et `media` : `media.create` (dépôt), `media.update` (texte alternatif), `media.move` (bucket d'origine et de destination, à la publication, la dépublication ou l'archivage), `media.delete` ; depuis M5, `partnership_type` et `partnership_axis` (mêmes actions que les contenus, plus `<ressource>.delete` pour un élément jamais publié) et `contact_message` : `contact_message.status_change` (ancien et nouveau état), `contact_message.update` (champ `internal_notes`), `contact_message.delete` ; depuis M4, `news` (mêmes actions que les contenus, `news.status` portant aussi la date de parution choisie, `news.reschedule` (ancienne et nouvelle date) et `news.delete` pour une actualité jamais publiée, action retirée en M7) ; depuis M7, `navigation` (mêmes actions que les contenus), `settings.update` et `social_link.update` (noms des champs, réseau), `user.invite` (rôle attribué), `user.role_change` (ancien et nouveau rôle), `user.deactivate`, `user.reactivate`, `user.update` (nom d'affichage), et `audit.purge` (nombre de lignes et durée, action système). Depuis M7, aucune suppression physique de contenu éditorial n'est possible : les actions `<ressource>.delete` ne concernent plus que les médias et les messages de contact. L'e-mail des comptes n'est jamais copié dans le journal. Les textes saisis, les noms de fichiers et les chemins de stockage ne sont jamais copiés dans le journal.

- Table en **ajout seul** : aucune modification ni suppression par l'application ; seule la purge planifiée (12 mois) supprime des lignes.
- L'écriture de l'entrée d'audit fait partie de l'opération : si elle échoue, l'opération est annulée ou signalée.
  Implémentation M1 : l'API écrit l'entrée après la modification (PostgREST n'offre pas de transaction) ; en cas d'échec, la requête répond 500 et l'échec est journalisé. Une fonction SQL transactionnelle pourra remplacer ce mécanisme.

## 9. Protection des API

| Mesure | Règle |
|---|---|
| Validation | `ValidationPipe` global : `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`. Un champ inconnu → **400** [M05]. |
| DTO | **Un DTO pour chaque route**, y compris les paramètres de chemin et de requête (slug par regex, `locale` en enum, `year` entier borné, `q` ≤ 100 caractères). DTO de création, de mise à jour et de changement de statut distincts. |
| Guards | Guard JWT **global**. `@Public()` n'est autorisé que sur : les `GET` publics du § 16.1, `GET /health`, `POST /contact`, `POST /newsletter/subscriptions`, `POST /newsletter/confirmations` et `POST /newsletter/unsubscriptions` (M8, décision du 22/12/2026 : jeton dans le corps, jamais dans l'URL). `RolesGuard` + `@Roles(...)` sur chaque route admin. |
| Rate limiting | Limite globale (`THROTTLE_TTL` / `THROTTLE_LIMIT`, aujourd'hui 100 req/min/IP). Limites renforcées : `POST /contact` 5/min, `POST /newsletter/subscriptions` 5/min, `POST /newsletter/confirmations` et `POST /newsletter/unsubscriptions` 10/min, `GET /search` 30/min. Dépassement → **429** [M10]. |
| Anti-robot | Honeypot sur contact et newsletter ; captcha activable si le spam persiste ; double confirmation pour l'infolettre. |
| CORS | Origines lues dans `CORS_ORIGINS` (production et préproduction uniquement en production). `credentials: false` tant que l'authentification se fait par en-tête Bearer. |
| En-têtes | **helmet** : CSP stricte, HSTS, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, suppression de `X-Powered-By`. |
| Pagination | `page` ≥ 1 ; `limit` par défaut 10, **plafond 50** ; réponse `{ data, meta: { page, limit, total, totalPages } }` (§ 16.3) [M23]. |
| Taille des requêtes | Corps JSON limité (ex. 100 Ko) ; fichiers via la route d'upload uniquement, avec leurs propres limites. |
| Réponses | Colonnes sélectionnées explicitement ; jamais de `select('*')` vers une route publique ; contenus publics filtrés `status = 'published'`. |
| Contenus riches | Assainis par `sanitize-html` (liste blanche) à l'enregistrement ; affichés côté React sans `dangerouslySetInnerHTML`, ou avec DOMPurify [M07]. |
| URL saisies | `https` uniquement (réseaux sociaux, profil du fondateur, liens de navigation externes) [M08]. |
| Uploads | Type MIME + extension + signature ; `image/webp`, `image/jpeg`, `image/png`, `application/pdf` ; SVG refusés ; taille max (images 5 Mo, PDF 20 Mo) ; nom régénéré ; dépôt dans `private-editorial` par défaut [M14]. |
| Configuration | Variables d'environnement validées au démarrage : le serveur refuse de démarrer si l'une manque ou est mal formée. HTTPS obligatoire en production. Documentation d'API désactivée en production. |
| Dépendances | `npm audit --audit-level=high` bloquant en CI ; Dependabot ; `npm ci` [M20]. |

## 10. Gestion des secrets et incidents

- **Variables du frontend** : seules des valeurs publiques préfixées `VITE_` (URL de l'API, et éventuellement l'URL Supabase et la clé publique pour la connexion admin).
- **Variables du backend** : tous les secrets, fournis par l'hébergeur ou par un `.env` local jamais commité ; seuls les fichiers `.env.example`, sans valeurs, sont versionnés.
- **Rotation** : en cas de fuite suspectée, régénérer la clé dans Supabase, mettre à jour l'hébergeur, redéployer, invalider les sessions, puis vérifier l'audit.
- **Incident** : désactiver les comptes concernés, révoquer les sessions, faire tourner les secrets, conserver les journaux et informer la Direction exécutive.

## 11. Données sensibles (§ 17.4)

- La plateforme est un site institutionnel d'information et de contact. **Le formulaire de contact ne collecte aucune donnée de santé** : il contient le nom, l’e-mail, l’organisation et le message (§ 15.1), et aucun champ médical.
- Une mention visible sous le formulaire demande de ne pas transmettre d'informations médicales ou personnelles de santé.
- Un message qui contient malgré tout des données de santé est anonymisé ou supprimé par l'Administrateur, sans être transféré.
- Toute évolution vers la collecte de données de santé exige un nouveau cadrage juridique, sécurité et fonctionnel, ainsi qu'une révision du threat model.

## 12. Décisions validées (20 décembre 2026)

Les propositions par défaut ont été retenues.

| Décision | Valeur retenue | Source |
|---|---|---|
| MFA | Obligatoire pour l'Administrateur depuis M7 (21/12/2026), recommandé pour les autres rôles | § 3 |
| Longueur minimale des mots de passe | 12 caractères (remplace les 14 proposés par le document de conception) | § 3 |
| Durée du jeton d'accès | 1 heure | § 6 |
| Déconnexion pour inactivité | 30 minutes | § 6 |
| Conservation des messages de contact | 24 mois | § 5.1 |
| Conservation des abonnés désinscrits | 30 jours après désabonnement | § 5.1 |
| Conservation des journaux d'audit | 12 mois | § 5.1, § 8.3 |
| Accès de l'Éditeur aux messages de contact | Non (Administrateur seul) | § 5.1 |
| Schéma `private` pour les tables confidentielles | Oui | § 5.1 |
| Limites de débit renforcées | Contact 5/min, newsletter 5/min, recherche 30/min | § 9 |
| Tailles maximales de fichiers | Images 5 Mo, PDF 20 Mo | § 9 |
| Vérification des mots de passe divulgués | À activer si le plan Supabase le permet | § 3 |
