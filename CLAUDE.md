# CLAUDE.md — PIWÈT SANTE AYITI

Plateforme institutionnelle (site public multilingue ht/fr/es/en + espace `/admin`) : **React.js** (Vite, `frontend/`) → **API NestJS** (`backend/`, préfixe `/api/v1`) → **Supabase PostgreSQL** (`supabase/`). Le cahier technique et fonctionnel fait foi : `docs/01-cahier-des-charges/cahier-technique-fonctionnel/`.

## Commandes

| Où | Commande | Rôle |
|---|---|---|
| `frontend/` | `npm run dev` · `npm run build` · `npm run lint` | Vite, build de production, oxlint |
| `backend/` | `npm run start:dev` · `npm run build` · `npm run lint` · `npm test` · `npm run test:e2e` | NestJS (ESM, Vitest) |
| `frontend/`, `backend/` | `npm audit --audit-level=high` | Dépendances vulnérables |
| racine | `npx supabase …` | CLI Supabase (config : `supabase/config.jsonc`) |

## Conventions

- Documentation et messages de commit en français. Branches et commits : voir « Workflow de développement » ci-dessous.
- Ne pas pousser sans demande explicite.
- Backend ESM : imports relatifs en `.js`, mocks `vi.fn()`.
- Aucun fichier `.env` réel n'est créé ni commité : seulement des `.env.example` sans valeurs secrètes.

## Workflow de développement

Plan, modules M0 à M9, calendrier et définition de terminé : [plan-developpement.md](docs/01-cahier-des-charges/plan-developpement.md).

### Branches

| Branche | Rôle | Règle |
|---|---|---|
| `main` | Production | Protégée. Reçoit uniquement des fusions depuis `develop` (version) ou `hotfix/*`. |
| `develop` | Préproduction | Intégration des tâches terminées, par pull request uniquement. |
| `feature/Mx-description` | Nouvelle fonctionnalité d'un module | Ex. `feature/M3-catalogue-publications`. |
| `fix/Mx-description` | Correction dans un module | Ex. `fix/M5-validation-email-contact`. |
| `hotfix/description` | Correction urgente en production | Créée depuis `main`, fusionnée dans `main` **et** `develop`. |
| `chore/description`, `docs/description` | Organisation, outillage, documentation hors module | Ex. `chore/organisation`. |

- **Une branche par tâche**, créée depuis `develop` (sauf `hotfix/*`, créée depuis `main`).
- **Jamais de commit direct sur `main` ni sur `develop`** : tout passe par une pull request, avec la CI verte et la checklist sécurité remplie.
- Ces règles sont imposées par la protection des branches sur GitHub : PR obligatoire, checks `backend` et `frontend` verts, branche à jour, administrateurs inclus. Le workflow `garde-main.yml` (check `source-main`) refuse en plus toute PR vers `main` qui ne vient pas de `develop` ou de `hotfix/*`.
- `Mx` est le numéro du module concerné (M0 à M9).

### Commits — Conventional Commits

Format : `type(portée): description` en français, à l'impératif ou au nominatif, sans point final.

| Type | Usage | Exemple |
|---|---|---|
| `feat(module)` | Nouvelle fonctionnalité | `feat(M3): filtre des publications par année` |
| `fix(module)` | Correction | `fix(M5): refuser les e-mails sans domaine` |
| `docs` | Documentation | `docs: plan de développement et workflow Git` |
| `chore` | Outillage, dépendances, configuration | `chore: mise à jour de vite` |
| `test` | Tests seuls | `test(M7): accès refusé au rôle traducteur` |

La portée peut aussi être une couche ou un domaine transversal (`security`, `identite`, `ci`) quand le changement ne relève d'aucun module.

### Contenu d'un module

**Un module = migration + RLS + module NestJS + pages React + traductions + tests.** Il livre aussi sa propre administration (routes `/admin/*` et écrans de gestion de ses contenus). Il est terminé seulement s'il respecte la « définition de terminé » du plan (§ 6) et les règles de sécurité ci-dessous.

### Validation entre modules

**Ne jamais passer au module suivant sans la validation explicite de l'utilisateur.** À la fin d'un module : présenter ce qui a été livré, ce qui a été vérifié, ce qui ne l'a pas été et les points ouverts, puis attendre la validation.

## Règles de sécurité obligatoires

Ces règles s'appliquent à **chaque modification de code**, sans exception. Elles découlent de :
- [threat-model.md](docs/05-architecture-securite/threat-model.md) — menaces M01 à M26 ;
- [politique-securite.md](docs/05-architecture-securite/politique-securite.md) ;
- [matrice-permissions.md](docs/05-architecture-securite/auth-rbac/matrice-permissions.md).

En cas de doute ou de conflit avec une demande, **appliquer la règle, puis signaler le conflit** ; ne jamais l'affaiblir en silence.

### 1. Toute route NestJS a un DTO validé et un guard explicite
- Le guard JWT est **global** : une route est protégée par défaut.
- `@Public()` est autorisé **uniquement** sur :
  - les `GET` publics du cahier § 16.1 ;
  - `GET /health` (réponse minimale `{status:'ok'}`, décision du 21/12/2026) ;
  - `POST /contact` ;
  - `POST /newsletter/subscriptions` ;
  - `POST /newsletter/confirmations` et `POST /newsletter/unsubscriptions` (double confirmation et désabonnement par lien, jeton dans le corps, décision du 22/12/2026).
  
  Toute autre utilisation est interdite.
- Chaque route admin porte `@Roles(...)` avec la liste exacte des rôles de la matrice. Un rôle non listé est refusé.
- **Un DTO class-validator par route**, pour le corps, les paramètres de chemin et les paramètres de requête. Le `ValidationPipe` global garde `whitelist: true`, `forbidNonWhitelisted: true` et `transform: true`.
- Les champs `role`, `status`, `owner_id`, `handled_by` ne sont acceptés que dans les DTO dédiés des routes qui y sont autorisées.
- Le rôle et `admin_profiles.is_active` sont **lus en base à chaque requête**. Ils ne sont jamais pris dans le frontend, le corps ou une revendication modifiable du jeton.
- Tout accès par id vérifie le rôle **et** le statut de la ressource. Un UUID ne protège rien.
- Les routes publiques à risque d'abus (`/contact`, `/newsletter/*`, `/search`) ont un `@Throttle` renforcé.
- Les listes paginées plafonnent `limit` à 50.

### 2. Toute requête de contenu public filtre `status = 'published'`
- Le filtre est appliqué dans le service NestJS. La clé `service_role` ignore la RLS : **la RLS ne protège pas l'API**.
- Publications et actualités : filtrer aussi `published_at <= now()`.
- Une ressource non publiée demandée par le public renvoie **404**.
- Les colonnes sont sélectionnées explicitement. Jamais de `select('*')` vers une route publique, jamais de champ interne (`internal_notes`, `owner_id`…) dans une réponse publique.

### 3. Aucun accès Supabase direct depuis le frontend pour les données métier
- Le frontend passe par l'API, via la couche `frontend/src/services/api/` (axios).
- `@supabase/supabase-js` n'est permis côté frontend que pour **l'authentification admin** (connexion, MFA, rafraîchissement), avec l'URL du projet et la clé **publique**.
- Le frontend ne contient jamais la clé `service_role`, un secret JWT ou des identifiants SMTP. Seules des variables `VITE_*` **non sensibles** sont permises.

### 4. Aucun secret dans le code, les logs ou les messages d'erreur
- Les secrets viennent des variables d'environnement du backend, validées au démarrage.
- Interdit dans les logs : mots de passe, jetons ou en-tête `Authorization`, clés, corps des requêtes contact et newsletter, contenu des messages. Les e-mails sont masqués.
- Les erreurs passent par le filtre d'exception global. Les 5xx renvoient un message générique avec `requestId`, sans trace d'exécution, sans SQL, sans message brut de PostgreSQL ou de Supabase.
- Si un secret apparaît dans un fichier suivi ou dans un historique : arrêter et prévenir l'utilisateur ; une rotation est nécessaire.

### 5. Aucun `dangerouslySetInnerHTML` sans assainissement
- Côté serveur, le texte riche est assaini **à l'enregistrement** par `sanitize-html`, avec une liste blanche de balises.
- Côté React, le rendu HTML passe par un composant unique qui applique DOMPurify. `dangerouslySetInnerHTML` n'apparaît nulle part ailleurs.
- Les URL saisies (réseaux sociaux, profil, liens) sont en `https` uniquement. Jamais de `href` construit à partir d'une entrée non validée.
- Upload : type MIME + extension + signature du fichier. Types autorisés : `image/webp`, `image/jpeg`, `image/png`, `application/pdf`. **SVG refusés.** Dépôt dans `private-editorial` par défaut, nom de fichier régénéré.

### 6. Chaque nouvelle table : RLS activée + politique écrite dans la même migration
- Une migration qui crée une table contient, dans le même fichier :
  - `alter table … enable row level security;` ;
  - les `revoke` nécessaires ;
  - les politiques prévues.
- Lecture `anon` seulement si `status = 'published'` ; aucune politique d'écriture pour `anon` ni `authenticated`.
- Aucune lecture anonyme, sous quelque forme que ce soit, de `contact_messages`, `newsletter_subscribers`, `admin_profiles`, `audit_logs`, `media_assets`.
- Les requêtes de `supabase/policies/rls/99_verifications.sql` doivent renvoyer zéro ligne après la migration.
- SQL : uniquement le constructeur paramétré de `supabase-js` ou des fonctions SQL à paramètres typés. **Aucune concaténation SQL**, aucune entrée utilisateur interpolée dans `.or()` / `.filter()`, aucun `EXECUTE` dynamique sur une entrée utilisateur.

### 7. Chaque nouvelle fonctionnalité qui ajoute une surface met à jour `threat-model.md`
- Une nouvelle surface est par exemple : une nouvelle route publique, un nouveau rôle, un bucket, un champ de fichier, une intégration externe ou un envoi d'e-mail.
- Mettre à jour dans la même branche :
  - les surfaces (§ 3) et les menaces (§ 5) de `threat-model.md` ;
  - si les droits changent, la matrice de permissions ;
  - si une action sensible apparaît, l'entrée `audit_logs` correspondante.
- Le formulaire de contact ne collecte **aucune donnée de santé** (cahier § 17.4). Aucun champ médical, nulle part.

### 8. Avant de terminer une tâche
1. Pour chaque projet modifié (`frontend/`, `backend/`) : `npm run build`, `npm run lint`, `npm test`.
2. `npm audit --audit-level=high` dans chaque projet modifié. Signaler toute vulnérabilité élevée ou critique, sans lancer `npm audit fix --force` sans accord.
3. Tests de sécurité concernés : pour toute route admin ajoutée ou modifiée, des tests e2e d'accès refusé :
   - sans jeton → 401 ;
   - compte inactif → 401 ;
   - rôle non autorisé → 403 ;
   - champ interdit → 400 ;
   - contenu non publié en public → 404.
4. Relire la checklist [checklist-pr.md](docs/05-architecture-securite/checklists/checklist-pr.md) et indiquer dans le compte rendu les points non respectés et leur raison.
5. Dans le compte rendu, dire ce qui a été vérifié et ce qui ne l'a pas été.
