# Déploiement — PIWÈT SANTE AYITI

Guide pour l'équipe qui met en ligne la préproduction puis la production. Il rassemble les exigences du module M9 (SEO et performance) et les points de mise en ligne relevés par les modules précédents. Le cahier (§ 19) et la [politique de sécurité](../05-architecture-securite/politique-securite.md) font foi.

Ordre conseillé : **base de données → API → site**. Le site se construit en lisant l'API publique.

## 0. Hébergement retenu (décision du 23/12/2026)

| Partie | Service | Adresse en préproduction | Réglages fournis dans le dépôt |
|---|---|---|---|
| Base de données, Auth, fichiers | **Supabase**, région `us-east-1` (Virginie) | `https://<projet>.supabase.co` | Migrations `supabase/migrations/` |
| API NestJS | **Render**, région Virginie | `https://piwet-sante-ayiti-api.onrender.com` | [`render.yaml`](../../render.yaml) |
| Site React | **Vercel** | `https://piwet-sante-ayiti.vercel.app` | [`frontend/vercel.json`](../../frontend/vercel.json) |
| Domaine (plus tard) | **Hostinger** pour l'achat, **Cloudflare** pour les DNS | `https://<domaine>` et `https://api.<domaine>` | § 5 |

Les adresses de préproduction dépendent des noms choisis à la création des projets : si un nom est déjà pris, reporter l'adresse obtenue partout où elle apparaît ci-dessous.

**Préproduction** : branche `develop`, offres gratuites, site **non indexé** (`SITE_NOINDEX=true`). L'API gratuite de Render se met en veille après 15 minutes sans requête et met environ une minute à se réveiller. **Production** : branche `main`, offres payantes (Supabase Pro pour les sauvegardes et l'absence de mise en veille, Render payant), domaine de l'institution, indexation activée.

### Mise en place pas à pas

Les secrets sont saisis **uniquement** dans les tableaux de bord de Supabase, Render et Vercel, jamais dans Git ni dans une conversation.

1. **Supabase** : créer le projet en région `us-east-1`, puis suivre le § 1 (sans oublier d'**exposer le schéma `private`**, étape 3). Noter l'adresse du projet, la clé **publique** (`publishable`) et la clé `service_role` (secrète, pour Render seulement).
2. **Render** : *New* → *Blueprint*, choisir le dépôt GitHub ; Render lit `render.yaml`. Saisir les trois valeurs demandées :
   - `SUPABASE_URL` : adresse du projet Supabase ;
   - `SUPABASE_SERVICE_ROLE_KEY` : clé `service_role` ;
   - `CORS_ORIGINS` : adresse du site sur Vercel, par exemple `https://piwet-sante-ayiti.vercel.app` (à corriger après l'étape 3 si l'adresse obtenue diffère).

   Vérifier ensuite que `https://<service>.onrender.com/api/v1/health` répond `{"status":"ok"}`.
3. **Vercel** : *Add New* → *Project*, choisir le dépôt GitHub, **Root Directory : `frontend`**. Le reste vient de `frontend/vercel.json`. Variables d'environnement (non secrètes) :
   - `VITE_API_URL` : `https://<service>.onrender.com/api/v1` ;
   - `VITE_SITE_URL` : `https://<projet>.vercel.app` ;
   - `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` : adresse et clé **publique** du projet Supabase ;
   - `SITE_NOINDEX` : `true` tant que le site est en préproduction.

   Dans *Settings → Git*, choisir `develop` comme branche de production pendant la préproduction. Dans *Settings → Git → Deploy Hooks*, créer un lien de déclenchement (§ 3, fraîcheur) : **ce lien est un secret**.
4. **Supabase Auth** : *Site URL* et adresses de redirection : `https://<projet>.vercel.app/admin`.
5. **Vérifications** du § 4.

## 1. Base de données (Supabase)

1. Appliquer les migrations de `supabase/migrations/` **dans l'ordre**, de `0001` à la dernière (`0016` au 23/12/2026). Avec la CLI : `npx supabase link --project-ref <projet>`, puis `npx supabase db push --remote` (essai à blanc d'abord avec `--dry-run`).
2. Exécuter `supabase/policies/rls/99_verifications.sql` : **chaque requête doit renvoyer zéro ligne**.
3. **Exposer le schéma `private` à l'API REST** : *Project Settings → Data API → Exposed schemas*, ajouter `private` à `public` et `graphql_public`, puis enregistrer. C'est l'équivalent, sur le projet hébergé, de `api.schemas` dans `supabase/config.jsonc` (réglage local, non transmis par `db push`).
   - **Pourquoi** : l'API NestJS lit dans ce schéma les profils d'administration, le journal d'audit, les messages de contact et les inscrits à l'infolettre (`.schema('private')` de supabase-js, avec la clé `service_role`). Sans ce réglage, toute route qui en dépend répond 500 : c'est le cas de `GET /api/v1/admin/me`, et donc de toute connexion à `/admin`.
   - **Sans risque pour le public** : `anon` et `authenticated` n'ont aucun droit `USAGE` sur `private` (migration 0001 ; contrôle 6 de `99_verifications.sql`). Une lecture avec la clé publique répond `permission denied for schema private`.
4. Créer le premier compte Administrateur : [premier-administrateur.md](../05-architecture-securite/auth-rbac/premier-administrateur.md).
5. Supabase Auth, sur le projet hébergé :
   - inscriptions fermées (`enable_signup: false`), mots de passe de 12 caractères au moins (déjà réglé dans `supabase/config.jsonc` pour le local) ;
   - adresses de redirection : l'adresse publique du site suivie de `/admin` ;
   - SMTP de l'institution pour les invitations et les réinitialisations ;
   - double authentification TOTP activée.
6. Planifier les purges, par exemple une fois par mois :
   - `select private.purge_contact_messages();` (messages de plus de 24 mois) ;
   - `select private.purge_audit_logs();` (journal de plus de 12 mois) ;
   - `select private.purge_newsletter_subscribers();` (infolettre : désabonnés depuis plus de 30 jours, inscriptions jamais confirmées depuis plus de 7 jours).
7. Régler un délai maximal d'exécution sur le rôle utilisé par l'API (par exemple `alter role service_role set statement_timeout = '5s';`), après avoir vérifié qu'il convient aux écrans d'administration.

## 2. API NestJS (`backend/`)

- **Variables** : celles de `backend/.env.example` (`PORT`, `NODE_ENV=production`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGINS`, `THROTTLE_TTL`, `THROTTLE_LIMIT`, `TRUST_PROXY`). Elles sont validées au démarrage. La clé `service_role` reste **uniquement** dans l'environnement de l'API. Sur Render, `PORT` est fourni par l'hébergeur ; les valeurs non secrètes sont dans `render.yaml`.
- **`CORS_ORIGINS`** : l'adresse publique exacte du site, en `https`. Elle sert aussi de lien de retour des invitations.
- **Commandes** : `npm ci --include=dev` (le compilateur Nest est une dépendance de développement), `npm run build`, puis `npm run start:prod`.
- **Une seule instance conseillée** au lancement. La limite de débit et le cache de lecture (M9) sont en mémoire, propres à chaque instance :
  - avec plusieurs instances, la limite de débit est comptée par instance ;
  - une instance qui n'a pas reçu une écriture d'administration peut servir l'ancienne version d'un contenu pendant 5 minutes au plus.
- **Derrière un proxy ou un équilibreur de charge** : l'API doit connaître la vraie adresse IP des visiteurs pour la limite de débit. `TRUST_PROXY` donne le nombre de proxys de confiance (réglage `trust proxy` d'Express) :
  - `0` (par défaut) : en local, l'en-tête `X-Forwarded-For` est ignoré ;
  - `1` : derrière le répartiteur de charge de Render (valeur de `render.yaml`) ;
  - `2` : si le proxy Cloudflare (nuage orange) est activé en plus devant l'API.

  Une valeur trop élevée permettrait à un visiteur de choisir son adresse et de contourner la limite. Render ne documente pas son nombre de proxys : vérifier après la mise en ligne (§ 4).
- **Cache de lecture (M9)** :
  - les routes publiques de contenu gardent leurs réponses 5 minutes en mémoire ;
  - le cache est vidé à chaque écriture d'administration ;
  - les réponses portent `Cache-Control: public, max-age=60`. Un CDN placé devant l'API peut donc les garder 60 secondes ; ne pas configurer de durée plus longue.
- **Surveillance** : `GET /api/v1/health` répond `{"status":"ok"}`. Render l'utilise comme contrôle de santé (`healthCheckPath`) ; un service externe (par exemple UptimeRobot) peut aussi l'interroger. L'outil de suivi des erreurs reste à choisir (cahier § 18.4).

### Infolettre (M8)

Elle est **désactivée par défaut**. Tant que `NEWSLETTER_ENABLED` vaut `false` :
- le site affiche « Inscription bientôt disponible » ;
- les routes publiques de l'infolettre répondent 404 ;
- aucun e-mail ne peut partir.

L'écran d'administration reste utilisable.

Pour l'activer, une fois la décision de l'institution prise :
1. **Choisir le fournisseur d'envoi** et créer l'adresse d'expédition (par exemple `infolettre@domaine`). Configurer **SPF, DKIM et DMARC** sur le domaine, sinon les e-mails arrivent en indésirables.
2. **Renseigner les variables de l'API** :
   - `NEWSLETTER_ENABLED=true` ;
   - `SMTP_URL` (secret) : `smtp://utilisateur:motdepasse@hôte:587` avec STARTTLS, ou `smtps://…:465` ;
   - `MAIL_FROM`, par exemple `PIWÈT SANTE AYITI <infolettre@domaine>` ;
   - `NEWSLETTER_DAILY_CAP` : 200 par défaut.

   Ces valeurs sont validées au démarrage : l'API refuse de démarrer si l'une est invalide.
3. **Vérifier `CORS_ORIGINS`** : sa première origine doit être l'adresse publique du site. Les liens de l'e-mail pointent vers `/:langue/infolettre/confirmation` et `/:langue/infolettre/desabonnement`.
4. **Tester en préproduction** :
   - inscription ;
   - réception de l'e-mail, et non en indésirables ;
   - confirmation ;
   - désabonnement ;
   - export CSV depuis `/admin/infolettre`.
5. **Fournir le lien vers la politique de confidentialité**, à ajouter au texte de consentement (version `v1`).

Pour envoyer une infolettre, l'Administrateur exporte les abonnés confirmés (CSV) et les charge dans l'outil d'envoi choisi par l'institution. Les désabonnements faits dans cet outil sont à reporter dans l'administration, ou inversement, selon l'outil.

En développement, la CLI Supabase fournit un serveur de test Mailpit : `SMTP_URL=smtp://127.0.0.1:54325`, boîte de réception sur http://127.0.0.1:54324.

## 3. Site React (`frontend/`)

### Variables du build

Elles sont lues **au moment du build** et ne doivent contenir aucun secret.

| Variable | Valeur en production | Rôle |
|---|---|---|
| `VITE_API_URL` | adresse publique de l'API, en `https`, avec `/api/v1` | données du site ; **lue aussi au build** pour pré-rendre les pages et les fiches publiées |
| `VITE_SITE_URL` | adresse publique du site, en `https`, sans barre finale | adresses canoniques, `hreflang`, Open Graph, `sitemap.xml`, `robots.txt` |
| `VITE_SUPABASE_URL` | adresse du projet Supabase | connexion à l'administration seulement |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | clé **publique** du projet | connexion à l'administration seulement ; jamais la clé `service_role` |
| `SITE_NOINDEX` | `true` en préproduction, absente en production | interdit l'indexation : `robots.txt` exclut tout le site et chaque page porte `noindex, nofollow` |

Sans `VITE_SITE_URL` en `https`, le build affiche un avertissement. Les adresses du sitemap et des aperçus de partage seraient alors fausses.

### Construire

```bash
cd frontend
npm ci
npm run build
```

Le build :
1. pré-rend toutes les pages publiques dans les 4 langues ;
2. lit dans l'API la liste des fiches publiées (domaines, services, publications, actualités) et les pré-rend aussi, **avec leur contenu** ;
3. supprime les fiches de réserve (`-reserve`) qu'il a dû créer pour les contenus encore vides ;
4. écrit `sitemap.xml` et `robots.txt`.

L'API doit donc être en ligne et accessible depuis la machine de build. Sinon, le site se construit sans contenu pré-rendu, comme en CI. Il fonctionne quand même, mais les moteurs de recherche ne voient plus le contenu.

### Mettre en ligne

- **Déployer uniquement `frontend/build/client/`.** Le dossier `build/server/` ne sert qu'au pré-rendu.
- **Repli** : seules `/admin`, `/admin/*` et les fiches publiées après le dernier build (`/{langue}/{expertise|services|publications|actualites}/{slug}`) servent `build/client/__spa-fallback.html` avec le code 200.
- **Adresses inconnues** : toute autre adresse sans fichier, y compris une langue inconnue, sert `build/client/404.html` avec le code **404**. Ce fichier est écrit par `npm run build` ; c'est la coquille de l'application, qui affiche « page introuvable » dans la langue de l'adresse (ANO-04 de la recette v1.0.0).
- **Fichiers `.data`** : ils doivent être servis tels quels. Une adresse `.data` absente doit répondre 404, et non par le repli.
- **`sitemap.xml` et `robots.txt`** : ils sont à la racine de `build/client/`. Après la mise en ligne, déclarer le sitemap dans Google Search Console et Bing Webmaster Tools.
- **Sur Vercel** : `frontend/vercel.json` fait déjà ce qui précède (dossier `build/client`, repli vers `__spa-fallback.html` limité aux adresses ci-dessus, `404.html` servi par Vercel pour les autres, adresses sans barre finale) et envoie les en-têtes de sécurité.
- **CSP** : l'hébergement est statique, sans nonce possible. La fin de build (`scripts/securite-html.mjs`) ajoute donc à **chaque page** sa propre CSP dans une balise `<meta>` :
  - `script-src` : les fichiers du site et, par leur empreinte SHA-256, les seuls scripts intégrés de la page (données du pré-rendu), **sans `'unsafe-inline'`** ;
  - `connect-src` : le site, l'API (`VITE_API_URL`) et le projet Supabase (`VITE_SUPABASE_URL`), adresses **exactes** lues au build ;
  - `img-src` : le site, le stockage Supabase et `data:` (QR code de la double authentification) ;
  - `font-src` et `style-src` : `'self'` seulement (Poppins et Inter hébergées avec le site) ;
  - aucun script ni ressource d'un autre domaine.

  Les directives impossibles dans une balise `<meta>` (`frame-ancestors 'none'`) sont dans l'en-tête envoyé par Vercel, avec `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` et `Strict-Transport-Security`. **Changer l'adresse de l'API ou de Supabase impose donc un nouveau build.**

### Fraîcheur après une publication

- **Visiteurs** : ils voient toujours la version à jour. Chaque page recharge ses données depuis l'API dans le navigateur.
- **Moteurs de recherche et aperçus de partage** : ils voient la version du **dernier build**.
- **À mettre en place** : relancer le build après chaque publication. Sur Vercel :
  - au début, appeler à la main le *Deploy Hook* créé à l'étape 3 du § 0 (requête `POST` sur son adresse, ou bouton *Redeploy* du tableau de bord) ;
  - plus tard, l'appeler automatiquement depuis l'API après une publication (évolution à prévoir ; l'adresse du lien est un secret, à garder dans l'environnement de l'API) ;
  - ou au minimum un build planifié chaque nuit.

## 4. Vérifications après la mise en ligne

- **`/api/v1/health`** répond.
- **Pages sans barre finale** : `/fr/a-propos` affiche la page À propos, `/fr/a-propos/` redirige vers `/fr/a-propos`, `/fr/recherche` redirige vers `/fr/publications` ; `/admin` affiche la connexion.
- **CSP** : dans la console du navigateur (accueil, une liste, une fiche, `/admin`), **aucune violation** de *Content Security Policy*.
- **Adresse des visiteurs (`TRUST_PROXY`)** : depuis deux connexions différentes (par exemple Wi-Fi et données mobiles), dépasser la limite de `POST /contact` (5 par minute) sur l'une ; l'autre doit rester acceptée. Si toutes deux sont bloquées ensemble, l'API voit l'adresse du proxy : revoir `TRUST_PROXY`.
- **Préproduction** : `/robots.txt` contient `Disallow: /`.
- **Fiche publiée** : le code source de la page (afficher la source, pas l'inspecteur) contient déjà le titre et le texte.
- **`/sitemap.xml` et `/robots.txt`** : ils sont accessibles et utilisent l'adresse publique en `https`.
- **Aperçu de partage** : vérifier une actualité avec les outils de Facebook (Sharing Debugger) et de LinkedIn (Post Inspector).
- **Performance** : mesure Lighthouse sur mobile, pour l'accueil, une liste et une fiche (temps de chargement, stabilité de la mise en page). Le rapport est à joindre à la recette.
- **Publication** : dépublier un contenu dans l'administration, puis vérifier qu'il disparaît du site public à la requête suivante.

## 5. Plus tard : domaine de l'institution (Hostinger et Cloudflare)

1. Acheter le domaine sur Hostinger.
2. Ajouter le domaine à Cloudflare (offre gratuite). **Avant** de changer les serveurs de noms, recopier dans Cloudflare les enregistrements existants de Hostinger, en particulier la messagerie (`MX`, `SPF`, `DKIM`) : sinon les e-mails de l'institution cessent de fonctionner.
3. Chez Hostinger, remplacer les serveurs de noms par ceux indiqués par Cloudflare.
4. Dans Cloudflare :
   - site : enregistrements donnés par Vercel (*Settings → Domains*), **proxy désactivé (nuage gris)**, comme Vercel le recommande ;
   - API : `CNAME api` vers `<service>.onrender.com`, nuage gris au départ (à déclarer aussi dans Render, *Settings → Custom Domains*) ;
   - chiffrement SSL/TLS : *Full (strict)*.
5. Mettre à jour, puis reconstruire le site :
   - Vercel : `VITE_SITE_URL=https://<domaine>`, `VITE_API_URL=https://api.<domaine>/api/v1`, supprimer `SITE_NOINDEX` en production ;
   - Render : `CORS_ORIGINS=https://<domaine>` ;
   - Supabase Auth : adresses de redirection vers `https://<domaine>/admin`.
6. Si le proxy Cloudflare (nuage orange) est activé plus tard devant l'API : `TRUST_PROXY=2` sur Render.
7. Déclarer le sitemap dans Google Search Console et Bing Webmaster Tools (§ 3).
