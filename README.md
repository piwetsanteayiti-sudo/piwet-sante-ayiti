# PIWÈT SANTE AYITI – Plateforme institutionnelle
Fòmasyon · Rechèch — React.js · NestJS · Supabase PostgreSQL

```
piwet-sante-ayiti/
├── docs/        Documentation (cahier, architecture, design, sécurité)
├── frontend/    Application React.js (site public + /admin)
├── backend/     API NestJS (/api/v1)
├── supabase/    Migrations, seed, politiques RLS et Storage
└── scripts/     Scripts utilitaires
```
Référence : docs/01-cahier-des-charges/cahier-technique-fonctionnel/

## Voir le site en local sans configuration (mode démo)

```bash
cd frontend
npm ci
npm run dev:demo
```

Le site s'ouvre sur http://localhost:5173 avec les contenus publiés des migrations (`supabase/migrations/`), dans les quatre langues. Une petite API locale, en lecture seule, les sert depuis une base PostgreSQL en mémoire (PGlite) : aucun fichier `.env`, aucune clé, aucun projet Supabase ni backend NestJS n'est nécessaire. Réservé au développement ; la connexion au vrai backend se configure au déploiement (`frontend/.env.example`, `backend/.env.example`).

Options : `npm run dev:demo -- --api-only` (API seule, sur http://localhost:3999/api/v1) ; `DEMO_API_PORT=4000` pour changer le port de l'API.
