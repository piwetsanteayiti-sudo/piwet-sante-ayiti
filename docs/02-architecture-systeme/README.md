# 02 – Architecture système
Flux : Navigateur → React.js → API NestJS (`/api/v1`) → Supabase PostgreSQL.
- `diagrammes/` : schémas des couches et des flux.
- `modele-donnees/` : tables, relations, contraintes et index (§15).
- `api/` : contrat REST public et admin, format de pagination (§16).
- [`deploiement.md`](deploiement.md) : mise en ligne de la base, de l'API et du site (variables du build, pré-rendu, sitemap, cache, vérifications).
