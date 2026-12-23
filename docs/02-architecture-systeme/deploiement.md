# Déploiement — PIWÈT SANTE AYITI

Guide pour l'équipe qui met en ligne la préproduction puis la production. Il rassemble les exigences du module M9 (SEO et performance) et les points de mise en ligne relevés par les modules précédents. Le cahier (§ 19) et la [politique de sécurité](../05-architecture-securite/politique-securite.md) font foi.

Ordre conseillé : **base de données → API → site**. Le site se construit en lisant l'API publique.

## 1. Base de données (Supabase)

1. Appliquer les migrations de `supabase/migrations/` **dans l'ordre**, de `0001` à la dernière (`0013` au 22/12/2026).
2. Exécuter `supabase/policies/rls/99_verifications.sql` : **chaque requête doit renvoyer zéro ligne**.
3. Créer le premier compte Administrateur : [premier-administrateur.md](../05-architecture-securite/auth-rbac/premier-administrateur.md).
4. Supabase Auth, sur le projet hébergé :
   - inscriptions fermées (`enable_signup: false`), mots de passe de 12 caractères au moins (déjà réglé dans `supabase/config.jsonc` pour le local) ;
   - adresses de redirection : l'adresse publique du site suivie de `/admin` ;
   - SMTP de l'institution pour les invitations et les réinitialisations ;
   - double authentification TOTP activée.
5. Planifier les purges, par exemple une fois par mois :
   - `select private.purge_contact_messages();` (messages de plus de 24 mois) ;
   - `select private.purge_audit_logs();` (journal de plus de 12 mois) ;
   - `select private.purge_newsletter_subscribers();` (infolettre : désabonnés depuis plus de 30 jours, inscriptions jamais confirmées depuis plus de 7 jours).
6. Régler un délai maximal d'exécution sur le rôle utilisé par l'API (par exemple `alter role service_role set statement_timeout = '5s';`), après avoir vérifié qu'il convient aux écrans d'administration.

## 2. API NestJS (`backend/`)

- **Variables** : celles de `backend/.env.example` (`PORT`, `NODE_ENV=production`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGINS`, `THROTTLE_TTL`, `THROTTLE_LIMIT`). Elles sont validées au démarrage. La clé `service_role` reste **uniquement** dans l'environnement de l'API.
- **`CORS_ORIGINS`** : l'adresse publique exacte du site, en `https`. Elle sert aussi de lien de retour des invitations.
- **Commandes** : `npm ci`, `npm run build`, puis `node dist/main.js`.
- **Une seule instance conseillée** au lancement. La limite de débit et le cache de lecture (M9) sont en mémoire, propres à chaque instance :
  - avec plusieurs instances, la limite de débit est comptée par instance ;
  - une instance qui n'a pas reçu une écriture d'administration peut servir l'ancienne version d'un contenu pendant 5 minutes au plus.
- **Derrière un proxy ou un équilibreur de charge** : l'API doit connaître la vraie adresse IP des visiteurs pour la limite de débit. Le réglage `trust proxy` d'Express **n'est pas encore dans le code**. Il est à ajouter selon l'hébergeur retenu, avant la mise en ligne.
- **Cache de lecture (M9)** :
  - les routes publiques de contenu gardent leurs réponses 5 minutes en mémoire ;
  - le cache est vidé à chaque écriture d'administration ;
  - les réponses portent `Cache-Control: public, max-age=60`. Un CDN placé devant l'API peut donc les garder 60 secondes ; ne pas configurer de durée plus longue.
- **Surveillance** : `GET /api/v1/health` répond `{"status":"ok"}`. Elle sert à la surveillance de disponibilité. L'outil de suivi des erreurs reste à choisir avec l'hébergement (cahier § 18.4).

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
- **Repli** : toute adresse sans fichier doit servir `build/client/__spa-fallback.html` avec le code 200. C'est le cas de `/admin/*` et des fiches publiées après le dernier build.
- **Fichiers `.data`** : ils doivent être servis tels quels. Une adresse `.data` absente doit répondre 404, et non par le repli.
- **`sitemap.xml` et `robots.txt`** : ils sont à la racine de `build/client/`. Après la mise en ligne, déclarer le sitemap dans Google Search Console et Bing Webmaster Tools.
- **En-têtes de sécurité du site**, CSP notamment :
  - `connect-src` : l'adresse de l'API et celle du projet Supabase ;
  - `img-src` : `'self'`, le domaine du stockage Supabase (couvertures, images) et `data:` (QR code de la double authentification) ;
  - `font-src` : `'self'` seulement (Poppins et Inter hébergées avec le site, aucun CDN de polices) ;
  - aucun script tiers.

### Fraîcheur après une publication

- **Visiteurs** : ils voient toujours la version à jour. Chaque page recharge ses données depuis l'API dans le navigateur.
- **Moteurs de recherche et aperçus de partage** : ils voient la version du **dernier build**.
- **À mettre en place** : relancer le build après chaque publication. Selon l'hébergeur, cela peut se faire :
  - par un lien de déclenchement (*deploy hook*), appelé à la main au début, puis automatiquement plus tard ;
  - ou au minimum par un build planifié chaque nuit.

## 4. Vérifications après la mise en ligne

- **`/api/v1/health`** répond.
- **Fiche publiée** : le code source de la page (afficher la source, pas l'inspecteur) contient déjà le titre et le texte.
- **`/sitemap.xml` et `/robots.txt`** : ils sont accessibles et utilisent l'adresse publique en `https`.
- **Aperçu de partage** : vérifier une actualité avec les outils de Facebook (Sharing Debugger) et de LinkedIn (Post Inspector).
- **Performance** : mesure Lighthouse sur mobile, pour l'accueil, une liste et une fiche (temps de chargement, stabilité de la mise en page). Le rapport est à joindre à la recette.
- **Publication** : dépublier un contenu dans l'administration, puis vérifier qu'il disparaît du site public à la requête suivante.
