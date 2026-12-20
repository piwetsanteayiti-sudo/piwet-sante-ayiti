## Description

<!-- Ce que change cette PR et pourquoi. Lien vers le ticket ou la section du cahier. -->

## Type de changement

- [ ] Fonctionnalité
- [ ] Correctif
- [ ] Documentation
- [ ] Maintenance / dépendances

## Vérifications effectuées

<!-- Commandes lancées, tests ajoutés, captures si l'interface change. -->

---

## Checklist sécurité

Détail de chaque point : [`docs/05-architecture-securite/checklists/checklist-pr.md`](../docs/05-architecture-securite/checklists/checklist-pr.md).
Cocher, ou écrire « n/a » avec une raison. Un point non respecté bloque la fusion.

- [ ] **DTO** : chaque route modifiée a un DTO validé (corps, paramètres, requête) ; aucun champ protégé (`role`, `status`…) accepté hors des routes autorisées ; aucune concaténation SQL.
- [ ] **Guard** : aucune nouvelle route `@Public()` hors de la liste autorisée ; `@Roles(...)` conforme à la matrice des permissions ; rôle lu en base ; contrôle du rôle et du statut sur chaque accès par id.
- [ ] **RLS** : toute nouvelle table a sa RLS et ses politiques dans la même migration ; aucune écriture ni lecture anonyme des tables confidentielles ; `99_verifications.sql` renvoie zéro ligne.
- [ ] **Statut publié** : toute lecture publique filtre `status = 'published'` dans le service (et `published_at <= now()` pour les publications et actualités) ; 404 sur un contenu non publié.
- [ ] **Secrets** : aucun secret dans le diff, les logs ou les erreurs ; pas de `.env` réel ; `.env.example` à jour ; aucune clé privilégiée dans le frontend.
- [ ] **XSS** : aucun `dangerouslySetInnerHTML` sans DOMPurify ; texte riche assaini côté serveur ; URL en `https` ; uploads contrôlés (MIME + extension + signature, SVG refusés).
- [ ] **Rate limit** : `@Throttle` renforcé sur contact, newsletter et recherche ; `limit` ≤ 50.
- [ ] **Logs** : aucune donnée personnelle, jeton ou contenu de message dans les logs ; actions sensibles inscrites dans `audit_logs`.
- [ ] **Tests d'accès refusé** : 401 sans jeton, 401 compte inactif, 403 rôle non autorisé, 400 champ interdit, 404 contenu non publié.
- [ ] **Threat model** : `threat-model.md` mis à jour si la PR ajoute une surface d'attaque.
- [ ] **CI** : lint, build et `npm audit --audit-level=high` verts.
