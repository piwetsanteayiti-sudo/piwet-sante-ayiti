# 05 – Architecture de sécurité
- `auth-rbac/` : Supabase Auth, validation JWT côté NestJS, rôles Administrateur / Éditeur / Traducteur (§17.1, §11.2).
- `rls-policies/` : politiques Row Level Security par type de données (§17.2).
- `storage-policies/` : buckets public-site-media, public-publications, private-editorial (§15.4).
- `checklists/` : XSS, CSRF, CORS, rate limiting, HTTPS, secrets, journalisation (§17.3).
Règle : aucune clé privilégiée dans le bundle React ni dans Git.
