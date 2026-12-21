# Checklist sécurité des pull requests — PIWÈT SANTE AYITI

À parcourir par l'auteur **et** par le relecteur de chaque PR vers `develop` ou `main`. Version courte cochable : [`.github/pull_request_template.md`](../../../.github/pull_request_template.md).

Références : [threat-model.md](../threat-model.md) (M01–M26), [politique-securite.md](../politique-securite.md), [matrice-permissions.md](../auth-rbac/matrice-permissions.md), règles de sécurité du [`CLAUDE.md`](../../../CLAUDE.md).

Un point **non applicable** se coche avec la mention « n/a » et une raison. Un point **non respecté** bloque la fusion, sauf dérogation écrite dans la PR et acceptée par le relecteur.

---

## 1. DTO et validation [M05, M06]

- [ ] Chaque route ajoutée ou modifiée a un DTO class-validator pour le corps, les paramètres de chemin et les paramètres de requête.
- [ ] Les types sont stricts :
  - `locale` en enum (ht, fr, es, en) ;
  - slug par regex `^[a-z0-9]+(-[a-z0-9]+)*$` ;
  - `year` entier borné ;
  - `q` ≤ 100 caractères ;
  - e-mail validé ;
  - longueurs maximales sur tous les textes.
- [ ] Les champs protégés (`role`, `status`, `owner_id`, `handled_by`) n'apparaissent que dans les DTO des routes autorisées à les modifier.
- [ ] Le `ValidationPipe` global n'a pas été affaibli (`whitelist`, `forbidNonWhitelisted`, `transform`).
- [ ] Aucune requête SQL construite par concaténation. Aucune entrée utilisateur interpolée dans `.or()`, `.filter()` ou un `EXECUTE` dynamique.

## 2. Guards et autorisations [M03, M04]

- [ ] Aucune nouvelle route `@Public()` hors de la liste autorisée : `GET` publics du § 16.1, `POST /contact`, `POST /newsletter/subscriptions`.
- [ ] Chaque route admin porte `@Roles(...)` conforme à la matrice des permissions. Si les droits changent, la matrice est mise à jour dans la même PR.
- [ ] Le rôle et `is_active` sont lus en base (`admin_profiles`), jamais depuis la requête ou le frontend.
- [ ] Tout accès par id vérifie le rôle **et** le statut de la ressource (IDOR).
- [ ] La sécurité ne repose pas sur le masquage d'un élément dans React.

## 3. RLS et base de données [M02]

- [ ] Toute nouvelle table a, dans la même migration : `enable row level security`, les `revoke` nécessaires et ses politiques.
- [ ] Aucune politique INSERT / UPDATE / DELETE pour `anon` ou `authenticated`.
- [ ] Aucune lecture anonyme de `contact_messages`, `newsletter_subscribers`, `admin_profiles`, `audit_logs`, `media_assets`.
- [ ] Les requêtes de `supabase/policies/rls/99_verifications.sql` renvoient zéro ligne après la migration.
- [ ] Les nouvelles policies Storage n'ouvrent ni écriture, ni listing, ni accès au bucket `private-editorial`.

## 4. Statut publié [M04, M16]

- [ ] Toute lecture publique de contenu filtre `status = 'published'` dans le service NestJS, sans s'appuyer sur la RLS, que la clé `service_role` ignore.
- [ ] Publications et actualités : `published_at <= now()`.
- [ ] Un contenu non publié demandé par le public renvoie 404.
- [ ] Les colonnes renvoyées sont sélectionnées explicitement. Aucun champ interne dans les réponses publiques.

## 5. Secrets [M11]

- [ ] Aucun secret, clé, jeton ou mot de passe dans le diff, y compris les tests, les fixtures, la documentation et les captures.
- [ ] Aucun fichier `.env` réel ajouté ; les `.env.example` ne contiennent aucune valeur secrète.
- [ ] Toute nouvelle variable d'environnement est ajoutée au `.env.example` et à la validation de configuration.
- [ ] Le frontend n'utilise que des variables `VITE_*` non sensibles ; aucune référence à `service_role`.
- [ ] Aucun accès Supabase aux données métier depuis le frontend (authentification admin seulement).

## 6. XSS et fichiers [M07, M08, M14, M15]

- [ ] Aucun nouveau `dangerouslySetInnerHTML` hors du composant de rendu assaini par DOMPurify.
- [ ] Le texte riche est assaini côté serveur (`sanitize-html`) à l'enregistrement.
- [ ] Les URL saisies sont limitées à `https` ; aucun `href` construit à partir d'une entrée non validée.
- [ ] Upload :
  - contrôle du type MIME, de l'extension et de la signature ;
  - liste blanche (webp, jpeg, png, pdf) ; SVG refusés ;
  - taille maximale ;
  - nom de fichier régénéré ;
  - dépôt dans `private-editorial` par défaut.
- [ ] Les URL signées ont une durée courte et ne sont générées qu'après contrôle du rôle.

## 7. Rate limiting et abus [M10, M23]

- [ ] Les routes publiques sensibles (contact, newsletter, recherche) ont un `@Throttle` renforcé.
- [ ] La pagination plafonne `limit` (50 maximum).
- [ ] Le honeypot ou l'anti-robot est conservé sur les formulaires publics.
- [ ] Aucun nouveau champ de formulaire ne collecte de données de santé (§ 17.4).

## 8. Logs, erreurs et audit [M16, M17, M18]

- [ ] Aucun log ne contient de mot de passe, de jeton ou d'en-tête `Authorization`, de clé, de corps de requête contact ou newsletter, ni de contenu de message.
- [ ] Les erreurs passent par le filtre global. Aucune trace d'exécution, aucun SQL, aucun message brut de Supabase ne remonte au client.
- [ ] Toute nouvelle action sensible (publication, archivage, suppression, changement de rôle ou de paramètre, statut d'un message) écrit une entrée `audit_logs` sans donnée personnelle.

## 9. Tests d'accès refusé [M03, M04, M05]

Pour chaque route admin ajoutée ou modifiée, des tests e2e vérifient :

- [ ] sans jeton → **401** ;
- [ ] jeton d'un compte `active = false` → **401** ;
- [ ] rôle non autorisé par la matrice → **403** ;
- [ ] champ non autorisé dans le corps → **400** ;
- [ ] contenu non publié demandé par une route publique → **404**.

## 10. Dépendances et CI [M20, M24]

- [ ] La CI est verte : lint, build et `npm audit --audit-level=high` pour le frontend et le backend.
- [ ] Toute nouvelle dépendance est justifiée dans la description de la PR (besoin, maintenance, alternatives) ; le fichier de verrouillage est commité.
- [ ] `npm audit fix --force` n'a pas été lancé sans accord.

## 11. Threat model

- [ ] Si la PR ajoute une surface d'attaque (route publique, rôle, bucket, upload, intégration externe, envoi d'e-mail), `threat-model.md` est mis à jour : surfaces au § 3, menaces au § 5.
