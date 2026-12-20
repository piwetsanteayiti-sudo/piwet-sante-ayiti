# 04 – Design UX/UI
- `identite-visuelle/` : logo officiel, couleurs, typographie (§18.2).
  Vert #087A3E · Vert foncé #055A2D · Rose #E83E8C · Blanc #FFFFFF · Appui #E6F3EB #FCE4EF #F3F4F6 #1F2937
- `maquettes/` : Annexes A à E du cahier, une page par dossier.
- `composants/` : cartes, boutons, formulaires, header/footer.
- `responsive/` : règles ordinateur ≥1024 px, tablette 768–1023 px, mobile <768 px (§18.1).

## Livrables design intégrés (archive `piwet_sante.rar`, déc. 2026)

| Fichier | Contenu | Cible côté code |
|---|---|---|
| `maquettes/plateforme-web-toutes-pages.pdf` | Export des 9 pages du site maquetté | Toutes les pages (`frontend/src/pages`) |
| `maquettes/mockups-prototype.html` | Mockups + prototype interactif | Parcours et transitions |
| `maquettes/accueil/accueil-desktop.html` · `accueil-mobile.html` | Page Accueil, ordinateur et mobile | Route `/`, `layouts`, header/footer |
| `maquettes/recherche-publications/recherche-publications-desktop.html` | Recherche et publications | Modules backend `research`, `publications`, `search` |
| `maquettes/partenariats-contact/partenariats-contact-desktop.html` | Partenariats et contact | Modules backend `partnerships`, `contact`, `newsletter` |
| `composants/guide-ui.pdf` | Guide UI (composants, états) | `frontend/src/components`, `frontend/src/styles` |
| `identite-visuelle/guide-identite-visuelle.png` | Gid idantite vizyèl (guide d'identité) | `frontend/src/styles` |
| `identite-visuelle/logo/piwet-sante-ayiti-logo.png` · `.jpg` | Logo officiel (copie PNG dans `frontend/src/assets/`) | Header, favicon, partage social |

Les maquettes HTML sont autonomes (aucune ressource externe) : les ouvrir directement dans un navigateur.

### Repères relevés dans les maquettes (à valider avec le Guide UI)
- Polices : **Poppins** (titres) et **Inter** (texte).
- Couleurs les plus utilisées : #087A3E, #055A2D, **#C8246E**, #E6F3EB, #FCE4EF, #E83E8C, #1F2937, #4B5563, #E5E7EB.
- Écart à trancher : le cahier indique le rose #E83E8C, les maquettes utilisent surtout #C8246E (teinte plus foncée, sans doute pour le contraste du texte).

### Pages encore sans maquette dédiée
`a-propos/` et `expertise/` (couvertes seulement par l'export PDF) ; pas de version mobile pour Recherche/publications et Partenariats/contact.

### Noms d'origine dans l'archive
| Nouveau nom | Nom d'origine |
|---|---|
| `plateforme-web-toutes-pages.pdf` | `UX_UI/Piwèt Santé Ayiti — Platfòm web.pdf` |
| `mockups-prototype.html` | `UX_UI/… - Mockups + prototype.html` |
| `accueil-desktop.html` / `accueil-mobile.html` | `UX_UI/… - Accueil — desktop.html` / `— mobile.html` |
| `recherche-publications-desktop.html` | `UX_UI/… - Recherche et publications — desktop.html` |
| `partenariats-contact-desktop.html` | `UX_UI/… - Partenariats et contact — desktop.html` |
| `guide-ui.pdf` | `UX_UI/… - Guide UI.pdf` |
| `../03-architecture-visuelle/wireframes/wireframes.pdf` | `UX_UI/… - Wireframes.pdf` |
| `guide-identite-visuelle.png` | `identite_visuel/Gid idantite vizyèl.png` |
| `../02-architecture-systeme/conception-uml-architecture-backend.*` | `Architecture_system/Piwèt Santé Ayiti — Conception UML, architecture et backend.*` |
| `../05-architecture-securite/conception-uml-architecture-backend-securite.*` | `secure_architecture/…` (même document + section Threat Modeling) |
| `../01-cahier-des-charges/cahier-technique-fonctionnel/Cahier_Technique_Piwet_Sante_Ayiti.pdf` | `cahier_projet/Cahier_Technique_Piwet_Sante_Ayiti.pdf` |
| *(non copié)* | `cahier_projet/…_V2_Logo_Officiel.pdf` : identique à `Cahier_Technique_Fonctionnel_V2.0.pdf` déjà présent |
