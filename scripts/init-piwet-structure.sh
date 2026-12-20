#!/usr/bin/env bash
# Initialise la structure du dépôt PIWÈT SANTE AYITI
# Usage : bash init-piwet-structure.sh [dossier_cible]
set -e
ROOT="${1:-piwet-sante-ayiti}"
mkdir -p "$ROOT" && cd "$ROOT"

# ---------- DOCUMENTATION ----------
D=docs
mkdir -p \
 $D/01-cahier-des-charges/cahier-technique-fonctionnel \
 $D/01-cahier-des-charges/contenus/{institution,expertise-domaines,services,publications,actualites,partenariats,fondateur,traductions/{ht,fr,es,en}} \
 $D/01-cahier-des-charges/decisions-a-valider \
 $D/02-architecture-systeme/{diagrammes,modele-donnees,api} \
 $D/03-architecture-visuelle/{arborescence,navigation,parcours-utilisateur,wireframes} \
 $D/04-design-ux-ui/{identite-visuelle/{logo,couleurs,typographie},maquettes/{accueil,a-propos,expertise,partenariats-contact,recherche-publications},composants,responsive} \
 $D/05-architecture-securite/{auth-rbac,rls-policies,storage-policies,checklists}

cat > $D/README.md <<'T'
# Documentation PIWÈT SANTE AYITI
| Dossier | Contenu | Réf. cahier |
|---|---|---|
| 01-cahier-des-charges | Cahier technique et fonctionnel, contenus institutionnels, décisions à valider | §1–11, §22 |
| 02-architecture-systeme | Couches React/NestJS/Supabase, flux, modèle de données, contrat API | §12, §14–16 |
| 03-architecture-visuelle | Arborescence, navigation, routes, parcours utilisateur, wireframes | §4, §10, §13.4 |
| 04-design-ux-ui | Identité visuelle, maquettes, composants, responsive, accessibilité | §5–9, §18 |
| 05-architecture-securite | Auth, RBAC, RLS, Storage, mesures applicatives | §17 |
T

cat > $D/01-cahier-des-charges/README.md <<'T'
# 01 – Cahier des charges
- `cahier-technique-fonctionnel/` : version officielle du cahier (V2.0 du 19/12/2026) et versions suivantes.
- `contenus/` : textes et fichiers fournis par l'institution, classés par rubrique. Les traductions vont dans `contenus/traductions/{ht,fr,es,en}`.
- `decisions-a-valider/` : suivi des points du §22 (statut juridique, gouvernance, fondateur, langue par défaut, menu, publications, réseaux sociaux, infolettre, hébergement, mentions légales).

Statuts des informations (§1.3) : **Exigence confirmée** · **Proposition technique** · **À valider**.
T

cat > $D/01-cahier-des-charges/decisions-a-valider/suivi-decisions.md <<'T'
# Suivi des décisions (§22)
| Sujet | Question | Statut | Validé par | Date |
|---|---|---|---|---|
| Statut institutionnel | Formulation juridique officielle | À valider | | |
| Gouvernance | Organes, hiérarchie, intitulés | À valider | | |
| Fondateur | Nom, diplômes, photo, biographie | À valider | | |
| Langue par défaut | HT confirmé ? | À valider | | |
| Menu final | Rubriques séparées ou groupées | À valider | | |
| Publications | Catalogue réel + PDF | À valider | | |
| Actualités | Contenus réels | À valider | | |
| Traductions | Textes HT/FR/ES/EN | À valider | | |
| Réseaux sociaux | URL officielles | À valider | | |
| Infolettre | Activation, fournisseur, consentement | À valider | | |
| E-mails automatiques | Notification nouveau message | À valider | | |
| Hébergement | Frontend, backend, domaine, région | À valider | | |
| Administration | Qui administre / publie / traduit | À valider | | |
| Mentions légales | Mentions, confidentialité, conservation | À valider | | |
T

cat > $D/02-architecture-systeme/README.md <<'T'
# 02 – Architecture système
Flux : Navigateur → React.js → API NestJS (`/api/v1`) → Supabase PostgreSQL.
- `diagrammes/` : schémas des couches et des flux.
- `modele-donnees/` : tables, relations, contraintes et index (§15).
- `api/` : contrat REST public et admin, format de pagination (§16).
T

cat > $D/03-architecture-visuelle/README.md <<'T'
# 03 – Architecture visuelle
- `arborescence/` : rubriques et routes (§4.1, §13.4).
- `navigation/` : header, menu, footer, fil d'Ariane (§4.3–4.4, §10.4).
- `parcours-utilisateur/` : parcours principal en 5 étapes (§10.3).
- `wireframes/` : schémas basse fidélité par page.
T

cat > $D/04-design-ux-ui/README.md <<'T'
# 04 – Design UX/UI
- `identite-visuelle/` : logo officiel, couleurs, typographie (§18.2).
  Vert #087A3E · Vert foncé #055A2D · Rose #E83E8C · Blanc #FFFFFF · Appui #E6F3EB #FCE4EF #F3F4F6 #1F2937
- `maquettes/` : Annexes A à E du cahier, une page par dossier.
- `composants/` : cartes, boutons, formulaires, header/footer.
- `responsive/` : règles ordinateur ≥1024 px, tablette 768–1023 px, mobile <768 px (§18.1).
T

cat > $D/05-architecture-securite/README.md <<'T'
# 05 – Architecture de sécurité
- `auth-rbac/` : Supabase Auth, validation JWT côté NestJS, rôles Administrateur / Éditeur / Traducteur (§17.1, §11.2).
- `rls-policies/` : politiques Row Level Security par type de données (§17.2).
- `storage-policies/` : buckets public-site-media, public-publications, private-editorial (§15.4).
- `checklists/` : XSS, CSRF, CORS, rate limiting, HTTPS, secrets, journalisation (§17.3).
Règle : aucune clé privilégiée dans le bundle React ni dans Git.
T

# ---------- CODE ----------
mkdir -p frontend/src/{app,pages,components,layouts,features,services/api,i18n/locales/{ht,fr,es,en},hooks,styles,assets} frontend/public
mkdir -p backend/src/{modules,common,config,database,auth,health} backend/test
for m in config auth content about expertise services research publications news partnerships founder contact newsletter search media admin audit; do
  mkdir -p backend/src/modules/$m
done
mkdir -p supabase/{migrations,seed,policies/{rls,storage},docs}
mkdir -p scripts

# .gitkeep dans les dossiers vides
find . -type d -empty -exec touch {}/.gitkeep \;

cat > .gitignore <<'T'
node_modules/
dist/
build/
.env
.env.*
!.env.example
*.log
.DS_Store
coverage/
.supabase/
T

cat > README.md <<'T'
# PIWÈT SANTE AYITI – Plateforme institutionnelle
Konsiltasyon · Rechèch — React.js · NestJS · Supabase PostgreSQL

```
piwet-sante-ayiti/
├── docs/        Documentation (cahier, architecture, design, sécurité)
├── frontend/    Application React.js (site public + /admin)
├── backend/     API NestJS (/api/v1)
├── supabase/    Migrations, seed, politiques RLS et Storage
└── scripts/     Scripts utilitaires
```
Référence : docs/01-cahier-des-charges/cahier-technique-fonctionnel/
T
echo "Structure créée dans : $(pwd)"
