# Premier Administrateur et accès à `/admin`

**Version** 1.0 · décembre 2026 · module M7 (PR B, `feature/M7-admin-connexion`)
**Références** : [matrice-permissions.md](matrice-permissions.md) ; [politique-securite.md](../politique-securite.md) § 3 et § 6 ; [threat-model.md](../threat-model.md) M01, M11, M12, M13.

Aucune inscription libre n'existe (`enable_signup = false`). Le premier compte Administrateur est créé **à la main**, une seule fois, par la personne qui détient l'accès au projet Supabase. Ensuite, les autres comptes sont invités depuis l'administration : `POST /api/v1/admin/users`, écran livré par la PR D.

## 1. Prérequis dans le projet Supabase (tableau de bord)

| Réglage | Valeur |
|---|---|
| Project Settings → Data API → Exposed schemas | `public`, `graphql_public` **et `private`**. L'API lit `private.admin_profiles` par l'API REST : sans ce schéma, `GET /api/v1/admin/me` répond 500 et aucune connexion n'aboutit. `anon` et `authenticated` n'ont aucun droit sur `private`. Voir [deploiement.md](../../02-architecture-systeme/deploiement.md) § 1. |
| Authentication → Sign In / Providers → Email | Activé ; **« Allow new users to sign up » désactivé** |
| Authentication → Multi-Factor | **TOTP activé** (inscription et vérification). L'API refuse un Administrateur sans jeton `aal2`. |
| Authentication → URL Configuration → Site URL | Origine publique du site, par exemple `https://<domaine>` |
| Authentication → URL Configuration → Redirect URLs | `https://<domaine>/admin`. C'est l'adresse des liens d'invitation et de réinitialisation ; elle doit être identique à la première origine de `CORS_ORIGINS` du backend, suivie de `/admin`. |
| Authentication → Emails → SMTP | Serveur SMTP de l'institution. L'envoi intégré de Supabase est limité et réservé aux essais. |
| Authentication → Sessions / JWT | Durée du jeton d'accès : 3600 s ; rotation du jeton de rafraîchissement activée |
| Mot de passe | 12 caractères au minimum ; protection contre les mots de passe divulgués si le plan l'offre |

Le frontend reçoit seulement `VITE_SUPABASE_URL` et la clé **publique** `VITE_SUPABASE_PUBLISHABLE_KEY` (voir `frontend/.env.example`). La clé `service_role` ne va **jamais** dans le frontend. Le frontend refuse d'ailleurs une clé secrète ou `service_role` : la connexion reste alors indisponible.

## 2. Créer le premier Administrateur

1. **Compte Supabase Auth.** Dans Authentication → Users, choisir « Invite user » et saisir l'adresse nominative de la personne : jamais d'adresse partagée.
2. **Profil d'administration.** Dans le SQL Editor, exécuter en remplaçant l'adresse et le nom :

   ```sql
   insert into private.admin_profiles (user_id, role, is_active, display_name)
   select id, 'admin', true, 'Prénom Nom'
   from auth.users
   where email = 'prenom.nom@exemple.org';
   ```

   Vérifier qu'une ligne et une seule a été insérée. Sans ce profil, l'API refuse le compte (401) et l'écran affiche « Ce compte n'a pas accès à l'administration ou il est désactivé ».
3. **Première connexion.** La personne ouvre le lien de l'e-mail : elle arrive sur `/admin`, choisit son mot de passe (12 caractères au minimum), puis **doit activer la double authentification**. Elle scanne le code QR avec une application TOTP (Aegis, Google Authenticator, Microsoft Authenticator…) et saisit le code. Avant cette étape, aucun écran ni aucune donnée d'administration n'est accessible.
4. **Contrôle.** Le tableau de bord s'affiche. « Mon compte » indique le rôle Administrateur et la double authentification activée.
5. **Codes de secours.** Dans « Mon compte », section « Double authentification », générer les 10 codes de secours et les garder hors ligne (papier, gestionnaire de mots de passe). Ils sont montrés une seule fois. Chacun permet, une seule fois, de retirer la clé TOTP si le téléphone est perdu.

Il est recommandé de créer **deux** comptes Administrateur nominatifs : l'API et la base refusent de rétrograder ou de désactiver le dernier Administrateur actif. Un second compte évite donc de dépendre d'une seule personne ou d'un seul téléphone.

## 3. Comptes suivants

Un Administrateur invite les autres personnes depuis l'administration : écran « Utilisateurs », PR D. En attendant, l'appel se fait sur `POST /api/v1/admin/users` avec `email`, `role` et `displayName`. L'invitation est envoyée par l'API avec la clé `service_role`, côté serveur. La personne invitée suit le même parcours : lien, mot de passe, puis code TOTP si son rôle est Administrateur. Le TOTP est seulement proposé à l'Éditeur et au Traducteur, depuis « Mon compte ».

## 4. Session dans le navigateur

| Règle | Mise en œuvre (frontend, `src/features/admin/`) |
|---|---|
| Stockage | `sessionStorage`, sous la clé `piwet.admin.auth` : la session disparaît à la fermeture de l'onglet. Aucun cookie, donc pas de CSRF. |
| Jeton | Envoyé uniquement dans `Authorization: Bearer` par le client `services/api/admin.js`, jamais par le client public. Il est rafraîchi automatiquement avant son expiration (1 h). |
| Inactivité | Déconnexion après **30 minutes** sans clic, touche, molette ni toucher. Elle s'applique aussi après un rechargement ou une mise en veille. |
| Fin de session | Le bouton « Se déconnecter » révoque la session de l'onglet auprès de Supabase. Une réponse 401 de l'API (compte désactivé, jeton révoqué ou expiré) ou un échec du rafraîchissement déconnecte aussi l'utilisateur, avec un message. |
| Liens reçus par e-mail | Les jetons arrivent dans le fragment `#…` de l'URL, qui n'est jamais envoyé à un serveur. Le client Supabase le lit puis l'efface aussitôt. Un lien expiré est retiré de l'URL et signalé. |
| Menu par rôle | Confort seulement : le rôle affiché vient de `GET /admin/me` (relu en base) et l'API refuse toute action non autorisée (403). |

## 5. Incidents

| Situation | Action |
|---|---|
| Téléphone TOTP perdu, avec un **code de secours** | Sur l'écran du code, choisir « Utiliser un code de secours » et saisir un code non utilisé : la clé TOTP est retirée, puis la personne active une nouvelle clé. Générer ensuite un nouveau lot de codes dans « Mon compte » (l'ancien lot reste valable jusque-là, moins le code utilisé). |
| Téléphone TOTP perdu sans code de secours (Éditeur, Traducteur ou Administrateur avec un second Administrateur actif) | L'autre Administrateur désactive le compte (PR D). Le détenteur du projet Supabase retire le facteur dans Authentication → Users → *utilisateur* → MFA. Le compte est ensuite réactivé, et la personne réactive le TOTP à sa connexion suivante. |
| Téléphone perdu par le **seul** Administrateur, sans code de secours | Le détenteur du projet Supabase retire le facteur dans le tableau de bord. La personne se reconnecte et active un nouveau TOTP. Créer ensuite un second Administrateur. |
| Départ d'un membre | Désactivation le jour même (PR D) : effet immédiat sur l'API et blocage du compte Supabase Auth. |
| Clé `service_role` exposée | Rotation immédiate (politique-securite.md § 10). |
