# Piwèt Santé Ayiti — Conception UML, architecture et backend

20 déc. 2026 ·

## Introduction

Ce document traduit le Cahier technique et fonctionnel V2.0 (19 décembre 2026) en modèles de conception : UML, architecture du site et conception du backend. Il respecte la pile imposée : React.js, NestJS et Supabase PostgreSQL.

| Élément | Valeur retenue |
| --- | --- |
| Source | Cahier technique et fonctionnel PIWÈT SANTE AYITI, V2.0 |
| Nature du système | Site institutionnel multilingue + espace d’administration |
| Langues | HT (défaut à confirmer), FR, ES, EN |
| Hors périmètre | Dossier patient, rendez-vous, téléconsultation, paiement, données médicales |
| Notation | UML 2.5, écrite en Mermaid (copiable dans mermaid.live, draw.io ou un dépôt Git) |

Conventions : « Exigence confirmée » = présent dans le cahier ; « Proposition technique » = choix de conception ajouté ici pour rendre la solution réalisable. Les choix marqués *proposition* restent à valider par l’équipe technique.

## Diagramme de cas d’utilisation

Cinq acteurs interagissent avec la plateforme : le visiteur public, trois rôles internes (Administrateur, Éditeur, Traducteur) et un acteur système (service e-mail). Le Traducteur et l’Éditeur héritent de l’acteur « Utilisateur authentifié » ; l’Administrateur hérite de l’Éditeur.

```mermaid
flowchart LR
    V([Visiteur])
    UA([Utilisateur authentifié])
    T([Traducteur])
    E([Éditeur])
    A([Administrateur])
    M([Service e-mail])

    T -.hérite.-> UA
    E -.hérite.-> UA
    A -.hérite.-> E

    subgraph PUB[Site public]
        UC1(Consulter les pages institutionnelles)
        UC2(Changer de langue HT/FR/ES/EN)
        UC3(Consulter domaines et services)
        UC4(Parcourir le catalogue de publications)
        UC4a(Filtrer par catégorie / année)
        UC4b(Télécharger un PDF public)
        UC5(Lire les actualités)
        UC6(Rechercher sur tout le site)
        UC7(Envoyer un message de contact / partenariat)
        UC8(S'inscrire à l'infolettre - à valider)
    end

    subgraph ADM[Espace d'administration]
        UC10(Se connecter)
        UC11(Gérer pages, domaines, services)
        UC12(Gérer publications et PDF)
        UC13(Gérer actualités)
        UC14(Publier / dépublier / archiver)
        UC15(Traduire les contenus)
        UC16(Gérer les médias)
        UC17(Traiter les messages de contact)
        UC18(Gérer utilisateurs et rôles)
        UC19(Gérer paramètres, navigation, réseaux)
        UC20(Consulter le journal d'audit)
        UC21(Gérer les abonnés infolettre)
    end

    V --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC7 & UC8
    UC4 -.extend.-> UC4a
    UC4 -.extend.-> UC4b

    UA --- UC10
    T --- UC15
    E --- UC11 & UC12 & UC13 & UC14 & UC15 & UC16 & UC17
    A --- UC18 & UC19 & UC20 & UC21
    UC11 -.include.-> UC10
    UC7 -.notifie.-> M
    UC8 -.confirme.-> M
```

| Cas | Acteur principal | Précondition | Résultat attendu | Source |
| --- | --- | --- | --- | --- |
| Envoyer un message de contact | Visiteur | Aucune | Message enregistré au statut « nouveau », identifiant interne, confirmation affichée | Cahier § 9.3 |
| Parcourir le catalogue | Visiteur | Aucune | Liste paginée (6 par page), filtres dans l’URL | Cahier § 8.3 |
| Publier un contenu | Éditeur | Connecté, rôle Éditeur ou Admin | Statut « published », `published_at` renseigné, cache invalidé | Cahier § 11.3, 18.4 |
| Traduire un contenu | Traducteur | Connecté | Traduction enregistrée pour une locale, sans accès aux paramètres | Cahier § 11.2 |
| Gérer les rôles | Administrateur | Connecté, rôle Admin | Rôle modifié et tracé dans `audit_logs` | Cahier § 11.2, 14.1 |

## Diagrammes d’activité

Trois activités décrivent le fonctionnement pas à pas, avec leurs décisions et leurs couloirs (qui fait quoi) : l’envoi d’un message de contact, le cycle éditorial d’une publication et la recherche dans le catalogue. Elles complètent les diagrammes de séquence, qui montrent les échanges techniques entre composants.

### A1 — Envoyer un message de contact / partenariat

```mermaid
flowchart TB
    subgraph VIS[Visiteur]
        S((Début)) --> A1[Ouvrir la page Contact]
        A1 --> A2[Saisir nom, e-mail, organisation, message]
        A2 --> A3[Cliquer « Envoyer le message »]
        E1[Corriger les champs signalés] --> A3
        F1[Lire la confirmation et la référence] --> Z((Fin))
    end
    subgraph FRONT[Application React]
        A3 --> B1{Champs valides côté client ?}
        B1 -- Non --> B2[Afficher les erreurs sous chaque champ]
        B2 --> E1
        B1 -- Oui --> B3[Envoyer POST /api/v1/contact]
        B6[Afficher le message de confirmation] --> F1
        B7[Afficher « Trop de tentatives, réessayez plus tard »] --> Z
    end
    subgraph API[API NestJS]
        B3 --> C1{Quota IP respecté ?}
        C1 -- Non --> B7
        C1 -- Oui --> C2{DTO valide et honeypot vide ?}
        C2 -- Non --> B2
        C2 -- Oui --> C3[Enregistrer le message, statut « nouveau »]
        C3 --> C4{Notification e-mail activée ?}
        C4 -- Oui --> C5[Notifier l'équipe sans le contenu du message]
        C4 -- Non --> C6[Renvoyer 201 + référence]
        C5 --> C6
        C6 --> B6
    end
```

### A2 — Cycle éditorial d’une publication

```mermaid
flowchart TB
    subgraph ED[Éditeur]
        S((Début)) --> A1[Se connecter à /admin]
        A1 --> A2[Créer la fiche : type, date, auteurs, mots-clés]
        A2 --> A3[Téléverser la couverture et le PDF]
        A3 --> A4[Saisir titre et résumé dans au moins une langue]
        A6[Soumettre pour révision] --> R1
        A7[Cliquer « Publier »] --> P1
    end
    subgraph TR[Traducteur]
        T1[Traduire HT / FR / ES / EN] --> A5
    end
    subgraph SYS[Système - API + base]
        A4 --> A5{Traductions requises complètes ?}
        A5 -- Non --> T1
        A5 -- Oui --> W{Workflow de révision activé ?}
        W -- Oui --> A6
        W -- Non --> A7
        P1{Rôle autorisé et PDF valide ?}
        P1 -- Non --> P2[Refus 403 ou 409 avec la raison]
        P2 --> A4
        P1 -- Oui --> P3[Statut published + published_at]
        P3 --> P4[Déplacer le PDF vers le bucket public]
        P4 --> P5[Écrire le journal d'audit]
        P5 --> P6[Invalider le cache : catalogue + accueil]
        P6 --> P7[Mettre à jour le sitemap]
        P7 --> Z((Fin : visible au public))
    end
    subgraph ADM[Administrateur]
        R1{Contenu approuvé ?}
        R1 -- Non --> R2[Renvoyer en brouillon avec commentaire]
        R2 --> A4
        R1 -- Oui --> P1
    end
```

### A3 — Rechercher et télécharger une publication

```mermaid
flowchart TB
    S((Début)) --> A1[Ouvrir /publications]
    A1 --> A2[Charger les filtres depuis l'URL]
    A2 --> A3[Afficher la liste paginée, 6 par page]
    A3 --> D1{Le visiteur affine ?}
    D1 -- Catégorie / année / mot-clé --> A4[Mettre à jour l'URL]
    A4 --> A5[Interroger l'API : publications publiées seulement]
    A5 --> D2{Résultats ?}
    D2 -- Non --> A6[Afficher l'état vide + « Réinitialiser les filtres »]
    A6 --> D1
    D2 -- Oui --> A3
    D1 -- Ouvre une fiche --> A7[Afficher la fiche détaillée]
    A7 --> D3{PDF public disponible ?}
    D3 -- Oui --> A8[Télécharger le PDF]
    D3 -- Non --> A9[Afficher « Document disponible sur demande » + lien Contact]
    A8 --> Z((Fin))
    A9 --> Z
```

Note : le libellé « Document disponible sur demande » est une *proposition* ; le cahier prévoit seulement que le bouton PDF n’apparaît que si un fichier public valide est attaché (§ 8.4).

## Diagrammes de séquence

Trois scénarios couvrent les flux critiques : l’envoi d’un message de contact, la consultation filtrée du catalogue et la publication d’un contenu par un éditeur. Dans les trois cas, React.js ne parle jamais directement à la base : tout passe par l’API NestJS (cahier § 12).

### S1 — Envoi d’un message de contact / partenariat

```mermaid
sequenceDiagram
    autonumber
    actor V as Visiteur
    participant UI as React (ContactPage)
    participant API as NestJS /api/v1/contact
    participant TH as ThrottlerGuard
    participant CS as ContactService
    participant DB as Supabase PostgreSQL
    participant MAIL as Service e-mail (à valider)

    V->>UI: Remplit nom, e-mail, organisation, message
    UI->>UI: Validation client (champs requis, format e-mail)
    UI->>API: POST /contact {nom, email, organisation, message, honeypot}
    API->>TH: Vérifier quota IP
    alt Quota dépassé
        TH-->>UI: 429 Too Many Requests
    else Quota OK
        API->>API: ValidationPipe (CreateContactDto)
        alt DTO invalide ou honeypot rempli
            API-->>UI: 400 Bad Request {erreurs par champ}
        else DTO valide
            API->>CS: create(dto)
            CS->>DB: INSERT contact_messages (statut = nouveau)
            DB-->>CS: id UUID
            opt Notification activée
                CS-)MAIL: Notifier l'équipe (sans contenu sensible)
            end
            CS-->>API: {id, statut}
            API-->>UI: 201 Created {reference}
            UI-->>V: Message de confirmation
        end
    end
```

### S2 — Consultation filtrée du catalogue de publications

```mermaid
sequenceDiagram
    autonumber
    actor V as Visiteur
    participant UI as React (PublicationsPage)
    participant Q as Cache client (TanStack Query)
    participant API as NestJS /api/v1/publications
    participant PS as PublicationsService
    participant C as Cache serveur
    participant DB as Supabase PostgreSQL

    V->>UI: Choisit catégorie, année, mot-clé
    UI->>UI: Met à jour l'URL (?category=&year=&q=&page=)
    UI->>Q: useQuery(publications, filtres)
    alt Résultat en cache client
        Q-->>UI: Données
    else
        Q->>API: GET /publications?locale=fr&category=&year=&q=&page=1&limit=6
        API->>API: Normaliser locale, page, limit (max 24)
        API->>PS: findPublished(filtres)
        PS->>C: get(clé filtres)
        alt Cache serveur valide
            C-->>PS: Résultat
        else
            PS->>DB: SELECT ... WHERE status = published AND locale = fr AND filtres (plein texte)
            DB-->>PS: lignes + total
            PS->>C: set(clé, résultat, TTL)
        end
        PS-->>API: {data, meta: page, limit, total, totalPages}
        API-->>Q: 200 OK
        Q-->>UI: Données
    end
    UI-->>V: Cartes + pagination (ou état vide)
    opt Téléchargement PDF
        V->>UI: Clique « Télécharger »
        UI->>DB: GET URL publique du bucket public-publications
    end
```

### S3 — Publication d’un contenu par un éditeur

```mermaid
sequenceDiagram
    autonumber
    actor E as Éditeur
    participant UI as React (/admin)
    participant AUTH as Supabase Auth
    participant API as NestJS /api/v1/admin
    participant G as JwtAuthGuard + RolesGuard
    participant SVC as PublicationsService
    participant DB as Supabase PostgreSQL
    participant AU as AuditService
    participant C as Cache serveur

    E->>UI: Connexion (e-mail + mot de passe)
    UI->>AUTH: signInWithPassword
    AUTH-->>UI: access_token JWT
    E->>UI: Clique « Publier » sur une publication
    UI->>API: PATCH /admin/publications/:id/status {status: published} + Bearer JWT
    API->>G: Vérifier signature JWT + profil admin_profiles
    alt Jeton invalide
        G-->>UI: 401 Unauthorized
    else Rôle insuffisant (traducteur)
        G-->>UI: 403 Forbidden
    else Autorisé (éditeur / admin)
        API->>SVC: changeStatus(id, published, user)
        SVC->>DB: Vérifier traduction obligatoire + PDF valide
        alt Prérequis manquant
            SVC-->>UI: 409 Conflict {traductions manquantes}
        else OK
            SVC->>DB: UPDATE status = published, published_at = now()
            SVC->>DB: Déplacer PDF private-editorial -> public-publications
            SVC->>AU: log(user, PUBLISH, publication, id)
            AU->>DB: INSERT audit_logs
            SVC->>C: Invalider clés publications + accueil
            SVC-->>UI: 200 OK {publication}
        end
    end
```

## Diagramme de classes du domaine

Chaque contenu localisé suit le même motif : une entité porteuse (slug, ordre, statut, dates) et une classe de traduction, avec au plus une traduction par locale. La classe abstraite `ContenuEditorial` factorise ce motif.

```mermaid
classDiagram
    direction TB

    class Locale {
        <<enumeration>>
        ht
        fr
        es
        en
    }
    class StatutContenu {
        <<enumeration>>
        draft
        review
        published
        archived
    }
    class TypePublication {
        <<enumeration>>
        article_scientifique
        rapport_technique
        etude_recherche
        note_politique
        guide_outil
    }
    class Role {
        <<enumeration>>
        admin
        editor
        translator
    }
    class StatutMessage {
        <<enumeration>>
        nouveau
        en_cours
        traite
        archive
    }

    class ContenuEditorial {
        <<abstract>>
        +UUID id
        +String slug
        +int ordre
        +StatutContenu status
        +DateTime created_at
        +DateTime updated_at
        +DateTime published_at
        +publier()
        +archiver()
        +estPublic() bool
    }
    class Traduction {
        <<abstract>>
        +UUID id
        +Locale locale
        +String titre
        +String resume
        +String seo_title
        +String seo_description
    }

    class Page
    class PageTraduction { +Text corps }
    class DomaineExpertise { +String icone\n+UUID image_id }
    class DomaineTraduction { +Text description_courte\n+Text description_longue }
    class Service { +String icone }
    class ServiceTraduction { +Text description }
    class AxeRecherche
    class RechercheTraduction { +Text description }
    class Publication {
        +TypePublication type
        +Date date_publication
        +String auteurs
        +String doi
        +String licence
        +String[] mots_cles
    }
    class PublicationTraduction { +Text description_detaillee }
    class Actualite { +Date date_actualite }
    class ActualiteTraduction { +Text corps }
    class ValeurInstitutionnelle { +String icone }
    class OrganeGouvernance { +UUID parent_id }
    class TypePartenaire
    class AxeCollaboration
    class ProfilFondateur {
        +String nom
        +UUID portrait_id
        +String lien_profil
    }
    class FondateurTraduction { +String fonction\n+String[] formations\n+Text biographie }

    class MediaAsset {
        +UUID id
        +String bucket
        +String chemin
        +String type_mime
        +int taille
        +String texte_alt
    }
    class MessageContact {
        +UUID id
        +String nom_complet
        +String email
        +String organisation
        +Text message
        +StatutMessage statut
        +Text suivi_interne
        +DateTime recu_le
    }
    class AbonneInfolettre {
        +UUID id
        +String email
        +bool consentement
        +String statut
        +DateTime inscrit_le
        +DateTime desabonne_le
    }
    class ParametresSite {
        +Locale langue_defaut
        +String email
        +String[] telephones
    }
    class LienSocial { +String reseau\n+String url\n+int ordre\n+bool visible }
    class ElementNavigation { +String route\n+UUID parent_id\n+int ordre\n+bool visible }
    class ProfilAdmin {
        +UUID id
        +UUID user_id
        +Role role
        +bool actif
    }
    class JournalAudit {
        +UUID id
        +String action
        +String ressource
        +UUID ressource_id
        +DateTime horodatage
        +JSON metadonnees
    }

    ContenuEditorial <|-- Page
    ContenuEditorial <|-- DomaineExpertise
    ContenuEditorial <|-- Service
    ContenuEditorial <|-- AxeRecherche
    ContenuEditorial <|-- Publication
    ContenuEditorial <|-- Actualite
    ContenuEditorial <|-- ValeurInstitutionnelle
    ContenuEditorial <|-- OrganeGouvernance
    ContenuEditorial <|-- TypePartenaire
    ContenuEditorial <|-- AxeCollaboration

    Traduction <|-- PageTraduction
    Traduction <|-- DomaineTraduction
    Traduction <|-- ServiceTraduction
    Traduction <|-- RechercheTraduction
    Traduction <|-- PublicationTraduction
    Traduction <|-- ActualiteTraduction
    Traduction <|-- FondateurTraduction

    Page "1" *-- "0..4" PageTraduction
    DomaineExpertise "1" *-- "0..4" DomaineTraduction
    Service "1" *-- "0..4" ServiceTraduction
    AxeRecherche "1" *-- "0..4" RechercheTraduction
    Publication "1" *-- "0..4" PublicationTraduction
    Actualite "1" *-- "0..4" ActualiteTraduction
    ProfilFondateur "1" *-- "0..4" FondateurTraduction

    Publication "0..*" --> "0..1" MediaAsset : couverture
    Publication "0..*" --> "0..*" MediaAsset : fichiers PDF
    Actualite "0..*" --> "0..1" MediaAsset : image
    ProfilFondateur --> "0..1" MediaAsset : portrait
    OrganeGouvernance "0..*" --> "0..1" OrganeGouvernance : parent
    ElementNavigation "0..*" --> "0..1" ElementNavigation : parent
    ParametresSite "1" o-- "0..*" LienSocial
    ProfilAdmin "1" --> "0..*" JournalAudit : auteur
    ProfilAdmin "1" --> "0..*" MediaAsset : proprietaire
    MessageContact --> StatutMessage
    ProfilAdmin --> Role
```

Règles portées par le modèle (cahier § 15.2) : unicité `(contenu_id, locale)` sur chaque traduction, contrôle des valeurs de `locale` et `status`, suppression logique par archivage plutôt que suppression physique des contenus éditoriaux.

## Diagrammes d’états

Seul l’état « published » rend un contenu visible au public ; l’archivage remplace la suppression physique. Les messages de contact suivent leur propre cycle de traitement interne.

### Cycle de vie d’un contenu éditorial (pages, publications, actualités, domaines, services)

```mermaid
stateDiagram-v2
    [*] --> draft : créer (éditeur)
    draft --> review : soumettre [workflow révision activé]
    review --> draft : renvoyer pour correction
    review --> published : approuver (admin / éditeur habilité)
    draft --> published : publier [sans révision]
    published --> draft : dépublier
    published --> archived : archiver
    draft --> archived : archiver
    archived --> draft : restaurer
    archived --> [*]

    note right of published
        Seul état lisible par le public (RLS)
        published_at renseigné, cache invalidé
        PDF déplacé vers public-publications
    end note
```

### Traitement d’un message de contact

```mermaid
stateDiagram-v2
    [*] --> nouveau : POST /contact valide
    nouveau --> en_cours : pris en charge (suivi interne)
    en_cours --> traite : réponse envoyée hors plateforme
    nouveau --> archive : spam / doublon
    traite --> archive : fin de durée de conservation
    archive --> [*] : purge selon politique (à valider)
```

| Transition | Rôles autorisés | Effets techniques |
| --- | --- | --- |
| draft → review | Éditeur, Traducteur (si autorisé) | Aucun effet public |
| review/draft → published | Éditeur, Administrateur | `published_at`, invalidation du cache, PDF rendu public, audit |
| published → archived | Éditeur, Administrateur | Retrait de la navigation et du sitemap, audit |
| nouveau → en\_cours → traite | Éditeur, Administrateur | Mise à jour `statut` et `suivi_interne`, audit |

## Architecture des données

Les données sont relationnelles (Supabase PostgreSQL), réparties en quatre familles : contenus éditoriaux localisés, interactions des visiteurs, fichiers et administration. Aucune donnée médicale n’est collectée (cahier § 3.4 et § 17.4).

### Modèle entité-association (MCD/MLD)

```mermaid
erDiagram
    SITE_SETTINGS ||--o{ SOCIAL_LINKS : "publie"
    NAVIGATION_ITEMS ||--o{ NAVIGATION_ITEMS : "parent de"

    PAGES ||--o{ PAGE_TRANSLATIONS : "traduite en"
    EXPERTISE_DOMAINS ||--o{ EXPERTISE_TRANSLATIONS : "traduit en"
    SERVICES ||--o{ SERVICE_TRANSLATIONS : "traduit en"
    RESEARCH_TOPICS ||--o{ RESEARCH_TRANSLATIONS : "traduit en"
    PUBLICATIONS ||--o{ PUBLICATION_TRANSLATIONS : "traduite en"
    NEWS ||--o{ NEWS_TRANSLATIONS : "traduite en"
    INSTITUTION_VALUES ||--o{ VALUE_TRANSLATIONS : "traduite en"
    GOVERNANCE_BODIES ||--o{ GOVERNANCE_TRANSLATIONS : "traduit en"
    GOVERNANCE_BODIES ||--o{ GOVERNANCE_BODIES : "parent de"
    PARTNERSHIP_TYPES ||--o{ PARTNERSHIP_TRANSLATIONS : "traduit en"
    PARTNERSHIP_AXES ||--o{ PARTNERSHIP_AXIS_TRANSLATIONS : "traduit en"
    FOUNDER_PROFILE ||--o{ FOUNDER_TRANSLATIONS : "traduit en"

    MEDIA_ASSETS |o--o{ PUBLICATIONS : "couverture / PDF"
    MEDIA_ASSETS |o--o{ NEWS : "image"
    MEDIA_ASSETS |o--o{ EXPERTISE_DOMAINS : "image"
    MEDIA_ASSETS |o--o| FOUNDER_PROFILE : "portrait"

    ADMIN_PROFILES ||--o{ MEDIA_ASSETS : "possède"
    ADMIN_PROFILES ||--o{ AUDIT_LOGS : "auteur de"
    ADMIN_PROFILES |o--o{ CONTACT_MESSAGES : "traite"

    PUBLICATIONS {
        uuid id PK
        text slug UK
        pub_type_t type
        date publication_date
        text authors
        text_array keywords
        uuid cover_id FK
        uuid pdf_id FK
        status_t status
        timestamptz published_at
    }
    PUBLICATION_TRANSLATIONS {
        uuid id PK
        uuid publication_id FK
        locale_t locale
        text title
        text summary
        tsvector search_vector
    }
    MEDIA_ASSETS {
        uuid id PK
        text bucket
        text path
        text mime_type
        int size_bytes
        text alt_text
        uuid owner_id FK
    }
    CONTACT_MESSAGES {
        uuid id PK
        text full_name
        text email
        text organisation
        text message
        text status
        text internal_notes
        uuid handled_by FK
        timestamptz received_at
    }
    NEWSLETTER_SUBSCRIBERS {
        uuid id PK
        text email UK
        bool consent
        text status
        timestamptz subscribed_at
        timestamptz unsubscribed_at
    }
    ADMIN_PROFILES {
        uuid id PK
        uuid user_id UK
        role_t role
        bool is_active
    }
    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        text action
        text resource
        uuid resource_id
        jsonb metadata
        timestamptz created_at
    }
```

Toutes les tables de contenu partagent les colonnes `id`, `slug`, `sort_order`, `status`, `created_at`, `updated_at`, `published_at`. Toutes les tables de traduction partagent `content_id`, `locale`, `title`, `summary`, `body`, `seo_title`, `seo_description`, avec une contrainte `UNIQUE (content_id, locale)`. `NEWSLETTER_SUBSCRIBERS` n’a pas de relation : c’est un module optionnel isolé.

### Flux de données

```mermaid
flowchart LR
    V[Visiteur] -- requêtes de lecture --> API
    V -- formulaire contact / infolettre --> API
    E[Éditeur / Traducteur / Admin] -- JWT + contenus, fichiers --> API
    API[API NestJS\nvalidation, rôles, cache] -- lecture : status = published --> DB[(PostgreSQL\ncontenus + traductions)]
    API -- écriture contrôlée --> DB
    API -- messages, abonnés --> PRIV[(Tables privées\ncontact_messages, newsletter_subscribers)]
    API -- journal --> AUD[(audit_logs)]
    API -- upload, déplacement --> ST[(Storage\n3 buckets)]
    V -- PDF et images publics --> ST
    API -- notification sans contenu --> MAIL[Fournisseur e-mail]
    DB -. sauvegarde quotidienne .-> BK[(Sauvegardes\nrétention à valider)]
```

### Classification, stockage et conservation

| Famille | Tables / buckets | Sensibilité | Accès public | Conservation (*proposition*) |
| --- | --- | --- | --- | --- |
| Contenus éditoriaux | pages, expertise, services, publications, news, about, partenariats + traductions | Publique une fois publiée | Lecture si `status = published` | Illimitée ; archivage au lieu de suppression |
| Paramètres | site\_settings, navigation\_items, social\_links | Publique | Lecture | Illimitée |
| Fichiers publics | `public-site-media`, `public-publications` | Publique | Lecture directe | Tant que le contenu lié est publié |
| Fichiers internes | `private-editorial` | Interne | Aucun ; URL signée limitée dans le temps | Supprimés 90 jours après archivage du contenu |
| Données personnelles | contact\_messages, newsletter\_subscribers | Personnelle (nom, e-mail, organisation) | Aucun | Messages : 24 mois ; abonnés : jusqu’au désabonnement + 30 jours |
| Administration | admin\_profiles | Interne | Aucun | Durée du compte |
| Traçabilité | audit\_logs | Interne, minimale | Aucun | 12 mois |

Les durées de conservation sont des valeurs de départ à faire valider par PIWÈT SANTE AYITI (cahier § 17.3 et § 22).

### Multilingue et recherche

- **Résolution de langue** : l’API renvoie la traduction de la locale demandée ; si elle manque, celle de la langue par défaut avec un indicateur `fallback: true`.
- **Traductions incomplètes** : une vue SQL `missing_translations` compte, par contenu, les locales absentes ; elle alimente le tableau de bord admin.
- **Recherche plein texte** : colonne `search_vector` générée (configuration `simple` + `unaccent`) sur chaque table de traduction, index GIN, et une vue `search_index` qui réunit pages, domaines, services, publications et actualités publiés pour `GET /search`.
- **Compteurs et années du catalogue** : calculés par requête (`GROUP BY type`, `GROUP BY extract(year ...)`) sur les publications publiées, jamais saisis à la main.

### Données initiales (seed)

| Jeu | Contenu | Source |
| --- | --- | --- |
| Domaines | 9 domaines + descriptions FR | Cahier § 7.1 |
| Services | 8 services + descriptions FR | Cahier § 7.2 |
| Valeurs | 7 valeurs | Cahier § 2.5 |
| Gouvernance | 4 organes et leur hiérarchie | Cahier § 2.7, à valider |
| Paramètres | E-mail, 2 téléphones, langue par défaut | Cahier § 9.4 |
| Publications | Aucune : les 6 exemples de maquette ne sont pas chargés comme données réelles | Cahier § 8.5 |

## Modélisation des données

La base compte 31 tables : 12 entités de contenu (menu compris), 12 tables de traduction (une par entité de contenu), 7 tables techniques ou personnelles. Le MCD suit la méthode Merise ; le MLD et le schéma relationnel en découlent par les règles de passage habituelles (association 1,N → clé étrangère côté N).

### MCD — Modèle conceptuel de données (Merise)

```mermaid
erDiagram
    CONTENU_LOCALISE ||--|{ TRADUCTION : "POSSÈDE (1,1)-(1,4)"
    PUBLICATION }o--o| FICHIER : "A_POUR_COUVERTURE (0,1)-(0,N)"
    PUBLICATION }o--o| FICHIER : "A_POUR_DOCUMENT (0,1)-(0,N)"
    ACTUALITE }o--o| FICHIER : "ILLUSTRE_PAR (0,1)-(0,N)"
    DOMAINE }o--o| FICHIER : "ILLUSTRE_PAR (0,1)-(0,N)"
    FONDATEUR |o--o| FICHIER : "A_POUR_PORTRAIT (0,1)-(0,1)"
    UTILISATEUR_ADMIN ||--o{ FICHIER : "TÉLÉVERSE (0,N)-(1,1)"
    UTILISATEUR_ADMIN ||--o{ EVENEMENT_AUDIT : "DÉCLENCHE (0,N)-(1,1)"
    UTILISATEUR_ADMIN |o--o{ MESSAGE_CONTACT : "TRAITE (0,N)-(0,1)"
    ORGANE_GOUVERNANCE |o--o{ ORGANE_GOUVERNANCE : "SUPERVISE (0,N)-(0,1)"
    ELEMENT_MENU |o--o{ ELEMENT_MENU : "CONTIENT (0,N)-(0,1)"
    PARAMETRES_SITE ||--o{ RESEAU_SOCIAL : "RÉFÉRENCE (0,N)-(1,1)"

    CONTENU_LOCALISE {
        string identifiant
        string slug
        int ordre
        string statut
        date date_publication
    }
    TRADUCTION {
        string langue
        string titre
        string resume
        string corps
    }
    FICHIER {
        string identifiant
        string emplacement
        string type_mime
        int taille
        string texte_alternatif
    }
    MESSAGE_CONTACT {
        string identifiant
        string nom_complet
        string email
        string organisation
        string message
        string statut
    }
    ABONNE_INFOLETTRE {
        string email
        bool consentement
        string statut
    }
```

`CONTENU_LOCALISE` est une entité générique (spécialisation Merise) : elle représente les 11 contenus traduisibles — page, domaine, service, axe de recherche, publication, actualité, valeur, organe de gouvernance, type de partenaire, axe de collaboration, fondateur. Chacun hérite de ses propriétés et porte les siennes (ex. `type` et `auteurs` pour la publication). `ABONNE_INFOLETTRE` n’est lié à aucune entité.

| Association | Entités | Cardinalités | Lecture |
| --- | --- | --- | --- |
| POSSÈDE | Contenu – Traduction | (1,4) – (1,1) | Un contenu a de 1 à 4 traductions ; une traduction appartient à un seul contenu |
| A\_POUR\_DOCUMENT | Publication – Fichier | (0,1) – (0,N) | Une publication a au plus un PDF principal |
| A\_POUR\_COUVERTURE | Publication – Fichier | (0,1) – (0,N) | Une publication a au plus une couverture |
| TÉLÉVERSE | Utilisateur – Fichier | (0,N) – (1,1) | Chaque fichier a un propriétaire |
| TRAITE | Utilisateur – Message | (0,N) – (0,1) | Un message est traité par au plus une personne à la fois |
| DÉCLENCHE | Utilisateur – Audit | (0,N) – (1,1) | Chaque événement d’audit a un auteur |
| SUPERVISE | Organe – Organe | (0,N) – (0,1) | Réflexive : l’Assemblée générale supervise les autres organes |
| CONTIENT | Menu – Menu | (0,N) – (0,1) | Réflexive : un menu parent contient des sous-menus |

### MLD — Modèle logique de données

Notation : **clé primaire** en tête, `#` = clé étrangère, `*` = unique.

```text
SITE_SETTINGS (id, default_locale, email, phones[], updated_at)
SOCIAL_LINKS (id, network*, url, sort_order, visible)
NAVIGATION_ITEMS (id, #parent_id → NAVIGATION_ITEMS, route, sort_order, visible, status)
NAVIGATION_TRANSLATIONS (id, #item_id → NAVIGATION_ITEMS, locale, label)

PAGES (id, slug*, page_type, status, published_at, created_at, updated_at)
PAGE_TRANSLATIONS (id, #page_id → PAGES, locale, title, summary, body, seo_title, seo_description)

EXPERTISE_DOMAINS (id, slug*, icon, #image_id → MEDIA_ASSETS, sort_order, status, published_at, …)
EXPERTISE_TRANSLATIONS (id, #domain_id → EXPERTISE_DOMAINS, locale, name, short_description, long_description)
SERVICES (id, slug*, icon, sort_order, status, published_at, …)
SERVICE_TRANSLATIONS (id, #service_id → SERVICES, locale, title, description)
RESEARCH_TOPICS (id, slug*, sort_order, status, …)
RESEARCH_TRANSLATIONS (id, #topic_id → RESEARCH_TOPICS, locale, title, description)

PUBLICATIONS (id, slug*, type, publication_date, authors, doi, license, keywords[],
              #cover_id → MEDIA_ASSETS, #pdf_id → MEDIA_ASSETS, sort_order, status, published_at, …)
PUBLICATION_TRANSLATIONS (id, #publication_id → PUBLICATIONS, locale, title, summary, description, search_vector)
NEWS (id, slug*, news_date, #image_id → MEDIA_ASSETS, status, published_at, …)
NEWS_TRANSLATIONS (id, #news_id → NEWS, locale, title, summary, body)

INSTITUTION_VALUES (id, icon, sort_order, status)
VALUE_TRANSLATIONS (id, #value_id → INSTITUTION_VALUES, locale, label, description)
GOVERNANCE_BODIES (id, #parent_id → GOVERNANCE_BODIES, sort_order, status)
GOVERNANCE_TRANSLATIONS (id, #body_id → GOVERNANCE_BODIES, locale, name, role, description)
PARTNERSHIP_TYPES (id, icon, sort_order, status)
PARTNERSHIP_TRANSLATIONS (id, #type_id → PARTNERSHIP_TYPES, locale, name, description)
PARTNERSHIP_AXES (id, sort_order, status)
PARTNERSHIP_AXIS_TRANSLATIONS (id, #axis_id → PARTNERSHIP_AXES, locale, label)
FOUNDER_PROFILE (id, full_name, #portrait_id → MEDIA_ASSETS*, profile_url, status)
FOUNDER_TRANSLATIONS (id, #founder_id → FOUNDER_PROFILE, locale, role, education[], biography)

MEDIA_ASSETS (id, bucket, path, file_name, mime_type, size_bytes, alt_text, #owner_id → ADMIN_PROFILES)
CONTACT_MESSAGES (id, full_name, email, organisation, message, status, internal_notes,
                  #handled_by → ADMIN_PROFILES, received_at, updated_at)
NEWSLETTER_SUBSCRIBERS (id, email*, consent, consent_at, status, subscribed_at, unsubscribed_at)
ADMIN_PROFILES (id, user_id* → auth.users, role, is_active, created_at, updated_at)
AUDIT_LOGS (id, #actor_id → ADMIN_PROFILES, action, resource, resource_id, metadata, created_at)
```

Par rapport au § 15.1 du cahier, une table est ajoutée (*proposition*) : `NAVIGATION_TRANSLATIONS`, pour traduire les libellés du menu dans les quatre langues.

### Schéma relationnel — types et motif commun

```sql
-- Types énumérés
create type locale_t   as enum ('ht','fr','es','en');
create type status_t   as enum ('draft','review','published','archived');
create type role_t     as enum ('admin','editor','translator');
create type msg_status_t as enum ('nouveau','en_cours','traite','archive');
create type pub_type_t as enum ('article_scientifique','rapport_technique',
  'etude_recherche','note_politique','guide_outil');

-- Motif « contenu localisé » (appliqué aux 11 contenus)
create table services (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  icon         text,
  sort_order   int  not null default 0,
  status       status_t not null default 'draft',
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table service_translations (
  id          uuid primary key default gen_random_uuid(),
  service_id  uuid not null references services(id) on delete cascade,
  locale      locale_t not null,
  title       text not null,
  description text,
  unique (service_id, locale)
);

-- Données personnelles
create table contact_messages (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null,
  email          text not null,
  organisation   text not null,
  message        text not null,
  status         msg_status_t not null default 'nouveau',
  internal_notes text,
  handled_by     uuid references admin_profiles(id) on delete set null,
  received_at    timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table admin_profiles (
  id           uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  role         role_t not null default 'editor',
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);
```

Le DDL de `publications`, `publication_translations` et `media_assets` figure dans la section « Conception du backend NestJS ». Ordre de création imposé par les clés étrangères : types → `admin_profiles` → `media_assets` → contenus → traductions → `contact_messages`, `newsletter_subscribers` → `audit_logs`.

### Relations entre tables

Chaque relation précise son action à la suppression : la règle générale est d’archiver les contenus et de ne jamais supprimer physiquement un fichier encore utilisé (cahier § 15.2).

| Table enfant (FK) | Table parent | Cardinalité | ON DELETE | Raison |
| --- | --- | --- | --- | --- |
| `*_translations.content_id` (12 tables) | Contenu correspondant | N:1, max 4 par parent | CASCADE | Une traduction n’existe pas sans son contenu |
| `publications.pdf_id` | `media_assets` | N:1, facultatif | RESTRICT | Interdit de supprimer un PDF rattaché à une publication |
| `publications.cover_id` | `media_assets` | N:1, facultatif | SET NULL | La publication reste valide sans couverture |
| `news.image_id`, `expertise_domains.image_id` | `media_assets` | N:1, facultatif | SET NULL | Image décorative remplacée par un visuel par défaut |
| `founder_profile.portrait_id` | `media_assets` | 1:1, facultatif | SET NULL | Le profil reste affichable |
| `media_assets.owner_id` | `admin_profiles` | N:1 | SET NULL | Le fichier survit au départ de son auteur |
| `contact_messages.handled_by` | `admin_profiles` | N:1, facultatif | SET NULL | L’historique du message est conservé |
| `audit_logs.actor_id` | `admin_profiles` | N:1 | RESTRICT | Un compte ayant agi est désactivé, jamais supprimé |
| `admin_profiles.user_id` | `auth.users` (Supabase) | 1:1 | RESTRICT | Désactiver le profil (`is_active = false`) plutôt que supprimer le compte : le lien avec `audit_logs` est conservé |
| `navigation_items.parent_id` | `navigation_items` | N:1 réflexive | RESTRICT | Retirer d’abord les sous-menus |
| `governance_bodies.parent_id` | `governance_bodies` | N:1 réflexive | RESTRICT | Le schéma hiérarchique reste cohérent |

### Contraintes d’intégrité

Les contraintes sont portées par la base, pas seulement par l’API : une écriture directe (migration, script, console Supabase) reste ainsi contrôlée.

| Type | Règle | Tables concernées |
| --- | --- | --- |
| Entité (PK) | `id uuid primary key default gen_random_uuid()` | Toutes |
| Unicité | `UNIQUE (content_id, locale)` | Les 12 tables de traduction |
| Unicité | `slug UNIQUE` | Contenus publics avec URL |
| Unicité | `email UNIQUE` | `newsletter_subscribers` |
| Unicité | `UNIQUE (bucket, path)` | `media_assets` |
| Domaine | `locale` de type `locale_t` (ht, fr, es, en) | Traductions, `site_settings` |
| Domaine | `status` de type `status_t` (draft, review, published, archived) | Contenus |
| Domaine (CHECK) | `slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` | Contenus avec slug |
| Domaine (CHECK) | `char_length(full_name) between 2 and 150` ; `char_length(message) between 1 and 5000` | `contact_messages` |
| Domaine (CHECK) | `email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'` | `contact_messages`, `newsletter_subscribers` |
| Domaine (CHECK) | `size_bytes > 0` ; `mime_type in ('image/webp','image/jpeg','image/png','application/pdf')` | `media_assets` |
| Domaine (CHECK) | `bucket in ('public-site-media','public-publications','private-editorial')` | `media_assets` |
| Domaine (CHECK) | `sort_order >= 0` | Contenus ordonnés |
| Cohérence (CHECK) | `status <> 'published' or published_at is not null` | Contenus |
| Cohérence (CHECK) | `status <> 'unsubscribed' or unsubscribed_at is not null` ; `consent = true` à l’inscription | `newsletter_subscribers` |
| Cohérence (CHECK) | `parent_id <> id` | Tables réflexives |
| Référentielle | FK avec ON DELETE explicite (tableau précédent) | Toutes les relations |
| Métier (trigger) | Une publication ne passe à `published` que si elle a au moins une traduction et, si `pdf_id` est renseigné, un PDF dans `public-publications` | `publications` |
| Métier (trigger) | `updated_at = now()` à chaque modification | Toutes les tables modifiables |
| Métier (trigger) | Ligne d’audit à chaque changement de `status` ou de `role` | Contenus, `admin_profiles` |
| Accès (RLS) | Lecture anonyme seulement si `status = 'published'` ; aucune lecture anonyme des tables personnelles | Toutes |

Exemple de trigger métier :

```sql
create or replace function check_publication_publishable()
returns trigger language plpgsql as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    if not exists (select 1 from publication_translations t where t.publication_id = new.id) then
      raise exception 'Publication % sans traduction : publication refusée', new.id
        using errcode = 'check_violation';
    end if;
    if new.pdf_id is not null and not exists (
      select 1 from media_assets m
      where m.id = new.pdf_id and m.bucket = 'public-publications'
    ) then
      raise exception 'PDF de la publication % non déplacé dans le bucket public', new.id
        using errcode = 'check_violation';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;

create trigger trg_publication_publishable
  before update of status on publications
  for each row execute function check_publication_publishable();
```

L’API NestJS traduit l’erreur `check_violation` en réponse 409 Conflict (voir la séquence S3). Conséquence pour S3 : le service déplace d’abord le PDF vers le bucket public et met à jour \`media\_assets.bucket\`, puis change le statut ; si le changement de statut échoue, il remet le PDF dans \`private-editorial\`.

### Stratégie de sauvegarde et de restauration

La stratégie suit la règle 3-2-1 : trois copies des données, sur deux supports différents, dont une hors de Supabase. Objectifs proposés : perte maximale de 24 heures de données (RPO) et remise en service en moins de 4 heures (RTO). Ces valeurs, les durées et le responsable sont à valider (cahier § 19.3).

| Couche | Ce qui est sauvegardé | Méthode | Fréquence | Rétention (*proposition*) |
| --- | --- | --- | --- | --- |
| 1. Sauvegardes Supabase | Base PostgreSQL complète | Sauvegardes automatiques de la plateforme ; restauration à un instant précis (PITR) si l’offre choisie la propose | Quotidienne, ou continue avec PITR | Selon l’offre Supabase retenue |
| 2. Export externe | Schéma + données (`pg_dump -Fc`), hors données Auth sensibles | Tâche planifiée (ex. GitHub Actions) vers un stockage objet externe, fichier chiffré | Chaque nuit | 7 quotidiennes, 4 hebdomadaires, 12 mensuelles |
| 3. Fichiers Storage | Buckets `public-site-media`, `public-publications`, `private-editorial` | Synchronisation incrémentale vers le même stockage externe | Chaque nuit | 30 jours de versions |
| 4. Code et structure | Migrations SQL, seed, politiques RLS, code React et NestJS | Dépôt Git privé + branches protégées | À chaque modification | Historique complet |
| 5. Configuration | Variables d’environnement, secrets | Coffre de secrets de l’hébergeur ou gestionnaire de mots de passe de l’équipe, jamais dans Git | À chaque changement | Version courante + précédente |

Règles d’exploitation :

- **Avant chaque mise en production** : sauvegarde manuelle de la base, puis application des migrations.
- **Chiffrement** : les exports externes sont chiffrés (ex. `age` ou GPG) ; la clé est conservée par deux personnes habilitées.
- **Données personnelles** : les messages et abonnés purgés selon la politique de conservation disparaissent aussi des sauvegardes à l’expiration de leur rétention.
- **Surveillance** : alerte e-mail si une tâche de sauvegarde échoue ou si le fichier produit est anormalement petit.
- **Test de restauration** : une fois par mois, restaurer le dernier export sur la préproduction, lancer les tests API et noter la durée réelle dans un registre.

Procédure de restauration (résumé) :

1. Mettre le site en mode maintenance (page statique) et bloquer les écritures admin.
2. Choisir le point de restauration : PITR Supabase si disponible, sinon dernier export externe valide.
3. Restaurer dans un nouveau projet ou schéma, puis vérifier le nombre de lignes des tables clés et les politiques RLS.
4. Restaurer les fichiers Storage manquants depuis la copie externe.
5. Basculer l’API vers la base restaurée, vider le cache et lancer les tests de fumée (accueil, catalogue, contact, connexion admin).
6. Lever la maintenance, consigner l’incident dans le registre et dans `audit_logs`.

## Conception architecturale du site

L’architecture retenue est en trois couches séparées (présentation React.js, API métier NestJS, persistance Supabase) avec un seul point d’entrée vers les données : l’API `/api/v1`. Les secrets restent côté serveur.

### Diagramme de composants

```mermaid
flowchart TB
    subgraph CLIENT[Navigateur - ordinateur, tablette, mobile]
        PUBAPP[Application publique React\npages, catalogue, formulaires]
        ADMAPP[Espace /admin React\néditeurs, médias, messages]
    end

    subgraph EDGE[CDN / hébergement frontend]
        STATIC[Pages pré-rendues + assets\nHTML, JS, CSS, images WebP]
    end

    subgraph API[API NestJS /api/v1]
        GW[Contrôleurs REST\nValidationPipe, Throttler, CORS, Helmet]
        MODS[Modules métier\nContent, Publications, News, Contact, Search...]
        SEC[AuthModule\nJwtAuthGuard + RolesGuard]
        AUD[AuditModule]
        CACHE[(Cache lecture\nmémoire / Redis)]
    end

    subgraph SUPA[Supabase]
        PG[(PostgreSQL\ntables, traductions, RLS, plein texte)]
        AUTH[Supabase Auth\ncomptes admin]
        ST[(Storage\npublic-site-media, public-publications, private-editorial)]
    end

    SMTP[Fournisseur e-mail\nnotifications, infolettre - à valider]

    PUBAPP --> STATIC
    PUBAPP -- JSON HTTPS --> GW
    ADMAPP -- JSON HTTPS + Bearer JWT --> GW
    ADMAPP -- connexion --> AUTH
    PUBAPP -- lecture PDF / images publics --> ST
    GW --> SEC --> MODS
    MODS --> CACHE
    MODS -- service_role --> PG
    MODS -- upload / URL signées --> ST
    SEC -- vérification JWT --> AUTH
    MODS --> AUD --> PG
    MODS --> SMTP
```

### Diagramme de déploiement (*proposition*, hébergeur non fixé par le cahier)

```mermaid
flowchart LR
    U[Utilisateurs en Haïti\net diaspora] -->|HTTPS| CDN
    subgraph N1[Noeud frontend - ex. Vercel / Netlify / Cloudflare Pages]
        CDN[CDN + rendu SSR/pré-rendu React]
    end
    subgraph N2[Noeud API - ex. Render / Railway / Fly.io, conteneur Docker]
        NEST[NestJS Node 22 LTS\n1 à 2 instances]
    end
    subgraph N3[Supabase - région la plus proche, ex. us-east-1]
        DB[(PostgreSQL 15+)]
        STO[(Storage)]
        AU[Auth]
    end
    CDN -->|/api/v1| NEST
    NEST --> DB
    NEST --> STO
    NEST --> AU
    subgraph ENV[Environnements]
        DEV[Développement local\nSupabase CLI]
        PRE[Préproduction]
        PROD[Production]
    end
    DEV -.migrations versionnées.-> PRE -.même pipeline CI/CD.-> PROD
```

### Architecture du frontend React.js

| Dossier (cahier § 12.2) | Contenu |
| --- | --- |
| `src/app` | Point d’entrée, routeur, providers (QueryClient, i18n, thème, auth) |
| `src/layouts` | `PublicLayout` (header, footer, fil d’Ariane), `AdminLayout` (barre latérale, garde) |
| `src/pages` | Une page par route publique et admin |
| `src/features` | Modules par domaine : `publications`, `news`, `contact`, `search`, `expertise`, `admin-*` |
| `src/components` | Composants partagés : `Card`, `Hero`, `Breadcrumb`, `Pagination`, `LanguageSwitcher`, `EmptyState` |
| `src/services/api` | Client HTTP unique (fetch/axios), un fichier par ressource, gestion du jeton |
| `src/i18n` | Fichiers `ht.json`, `fr.json`, `es.json`, `en.json` pour les libellés d’interface |
| `src/hooks` | `useLocale`, `usePublications`, `useAuth`, `useDebounce` |
| `src/styles` | Jetons de couleur : vert #087A3E, vert foncé #055A2D, rose #E83E8C, tons d’appui |

Choix techniques proposés :

- **Rendu et SEO** : React avec un framework de rendu serveur ou pré-rendu (React Router v7 en mode framework, ou Vite + pré-rendu des routes publiques) pour satisfaire le § 13.4 ; l’espace `/admin` reste rendu côté client.
- **Données serveur** : TanStack Query (cache, états loading/empty/error/success).
- **Formulaires** : React Hook Form + Zod, schémas alignés sur les DTO NestJS.
- **Multilingue** : deux niveaux. Libellés d’interface dans `src/i18n` (react-i18next) ; contenus éditoriaux reçus de l’API avec `?locale=`. La locale figure dans l’URL (`/ht/publications`, `/fr/publications`) pour le SEO et les balises `hreflang`.
- **Changement de langue** : conserve la route courante ; si la traduction n’existe pas, afficher la langue par défaut avec un avis.

### Plan des routes et navigation

```mermaid
flowchart TB
    ROOT["/:locale"] --> HOME["/ Accueil"]
    ROOT --> ABOUT["/a-propos"]
    ROOT --> EXP["/expertise"] --> EXPD["/expertise/:slug"]
    ROOT --> SRV["/services"] --> SRVD["/services/:slug"]
    ROOT --> RES["/recherche"]
    ROOT --> PUBL["/publications"] --> PUBD["/publications/:slug"]
    ROOT --> NEWS["/actualites"] --> NEWSD["/actualites/:slug"]
    ROOT --> PART["/partenariats"]
    ROOT --> CONT["/contact"]
    ROOT --> FOND["/fondateur"]
    ROOT --> SRCH["/recherche-site?q="]
    ADMIN["/admin (protégé)"] --> AD1["tableau-de-bord"]
    ADMIN --> AD2["pages, navigation"]
    ADMIN --> AD3["expertise, services"]
    ADMIN --> AD4["publications, actualites"]
    ADMIN --> AD5["a-propos, partenariats, fondateur"]
    ADMIN --> AD6["medias"]
    ADMIN --> AD7["messages"]
    ADMIN --> AD8["utilisateurs, parametres, infolettre"]
```

Note : la recherche globale utilise `/recherche-site` (*proposition*) pour ne pas entrer en conflit avec la rubrique `/recherche` (activités de recherche).

### Exigences transversales

| Thème | Décision de conception |
| --- | --- |
| Responsive | Points de rupture 768 px et 1024 px ; grille 3 / 2 / 1 colonnes |
| Accessibilité | WCAG AA, HTML sémantique, focus visible, `prefers-reduced-motion` |
| Performance | Images WebP/AVIF, lazy loading, cache HTTP sur contenus publics, invalidation à la publication |
| SEO | Métadonnées par page et par langue, sitemap XML généré par l’API, `robots.txt`, canonical |
| Observabilité | Suivi d’erreurs frontend et API (ex. Sentry), sonde `/health`, temps de réponse |

## Conception du backend NestJS

Le backend est une API REST modulaire : 17 modules métier (cahier § 14.1), chacun découpé en contrôleur, service et dépôt. Les contrôles d’accès se font dans NestJS, et la RLS Supabase sert de seconde barrière.

### Dépendances entre modules

```mermaid
flowchart TB
    APP[AppModule]
    subgraph TRANS[Transverses - src/common, src/config]
        CFG[ConfigModule]
        DBM[DatabaseModule\nclient Supabase service_role]
        AUTH[AuthModule]
        AUD[AuditModule]
        MED[MediaModule]
        CACHE[CacheModule]
        HLT[HealthModule]
    end
    subgraph PUB[Contenus publics]
        CNT[ContentModule\npages, navigation, paramètres]
        ABT[AboutModule]
        EXP[ExpertiseModule]
        SRV[ServicesModule]
        RES[ResearchModule]
        PUBL[PublicationsModule]
        NEWS[NewsModule]
        PART[PartnershipsModule]
        FND[FounderModule]
        SRCH[SearchModule]
    end
    subgraph INT[Interactions]
        CTC[ContactModule]
        NWL[NewsletterModule - optionnel]
    end
    ADM[AdminModule\nroutes /admin/*]

    APP --> TRANS & PUB & INT & ADM
    PUB --> DBM & CACHE
    PUBL & NEWS & FND & EXP --> MED
    SRCH --> DBM
    CTC & NWL --> DBM
    ADM --> AUTH & AUD
    ADM -. réutilise les services .-> PUB & INT
    AUTH --> DBM
    MED --> DBM
```

### Couches internes d’un module (exemple : PublicationsModule)

```mermaid
classDiagram
    direction LR
    class PublicationsController {
        +findAll(query PublicationQueryDto)
        +findOne(slug, locale)
    }
    class AdminPublicationsController {
        +create(dto CreatePublicationDto)
        +update(id, dto UpdatePublicationDto)
        +changeStatus(id, dto ChangeStatusDto)
        +upsertTranslation(id, locale, dto)
        +attachFile(id, file)
    }
    class PublicationsService {
        +findPublished(filters) Paginated
        +findBySlug(slug, locale)
        +create(dto, user)
        +changeStatus(id, status, user)
        -assertPublishable(publication)
    }
    class PublicationsRepository {
        +search(filters) rows, total
        +findById(id)
        +insert(entity)
        +update(id, patch)
        +upsertTranslation(id, locale, data)
    }
    class MediaService {
        +upload(file, bucket)
        +move(path, fromBucket, toBucket)
        +signedUrl(path, ttl)
    }
    class AuditService { +log(user, action, resource, id) }
    class CacheService { +get() +set() +invalidate(prefix) }

    PublicationsController --> PublicationsService
    AdminPublicationsController --> PublicationsService
    PublicationsService --> PublicationsRepository
    PublicationsService --> MediaService
    PublicationsService --> AuditService
    PublicationsService --> CacheService
```

### Arborescence du projet

```text
backend/
├── src/
│   ├── main.ts                    # bootstrap, Helmet, CORS, ValidationPipe global, prefix /api/v1
│   ├── app.module.ts
│   ├── config/                    # schéma de validation des variables (Joi/Zod)
│   ├── database/                  # SupabaseProvider (service_role), helpers de pagination
│   ├── auth/                      # JwtStrategy, JwtAuthGuard, RolesGuard, @Roles(), @CurrentUser()
│   ├── common/
│   │   ├── dto/                   # PaginationQueryDto, LocaleQueryDto
│   │   ├── filters/               # AllExceptionsFilter -> format d'erreur unique
│   │   ├── interceptors/          # LoggingInterceptor, TransformInterceptor
│   │   └── enums/                 # Locale, ContentStatus, Role, PublicationType
│   ├── health/
│   └── modules/
│       ├── content/  about/  expertise/  services/  research/
│       ├── publications/
│       │   ├── publications.module.ts
│       │   ├── publications.controller.ts
│       │   ├── admin-publications.controller.ts
│       │   ├── publications.service.ts
│       │   ├── publications.repository.ts
│       │   └── dto/
│       ├── news/  partnerships/  founder/  contact/  newsletter/
│       ├── search/  media/  admin/  audit/
├── test/                          # tests e2e (supertest)
└── supabase/
    ├── migrations/                # SQL versionné
    └── seed.sql                   # 9 domaines, 8 services, paramètres
```

### Contrat d’API

Préfixe `/api/v1`, JSON UTF-8. Les listes renvoient `{ data: [...], meta: { page, limit, total, totalPages } }`. Les routes publiques ne renvoient que des contenus au statut `published`.

| Méthode et route | Accès | Usage | Codes |
| --- | --- | --- | --- |
| `GET /site-settings`, `/navigation` | Public | Paramètres et menus localisés | 200 |
| `GET /pages/:slug`, `/about`, `/founder` | Public | Contenus institutionnels | 200, 404 |
| `GET /expertise`, `/expertise/:slug` | Public | 9 domaines et détail | 200, 404 |
| `GET /services`, `/services/:slug` | Public | 8 services et détail | 200, 404 |
| `GET /publications?locale&category&year&q&page&limit` | Public | Catalogue filtré | 200, 400 |
| `GET /publications/years`, `/publications/categories` | Public | Années réelles et compteurs calculés (*proposition*) | 200 |
| `GET /news`, `/news/:slug` | Public | Actualités | 200, 404 |
| `GET /partnerships`, `/research` | Public | Partenariats, axes de recherche | 200 |
| `GET /search?q&locale` | Public, limité | Recherche transversale | 200, 400, 429 |
| `POST /contact` | Public, limité | Message de contact | 201, 400, 429 |
| `POST /newsletter/subscriptions` | Public, limité | Inscription (si activée) | 201, 400, 409, 429 |
| `GET /sitemap.xml` | Public | Sitemap multilingue (*proposition*) | 200 |
| `/admin/{pages,navigation,expertise,services,publications,news,about,partnerships,founder}` | Éditeur, Admin | CRUD, statut, traductions | 200, 201, 204, 401, 403, 404, 409 |
| `PUT /admin/{ressource}/:id/translations/:locale` | Éditeur, Traducteur | Traduction d’un contenu | 200, 401, 403 |
| `POST /admin/media`, `DELETE /admin/media/:id` | Éditeur, Admin | Téléversement, suppression si inutilisé | 201, 204, 409 |
| `GET/PATCH /admin/contact-messages` | Éditeur, Admin | Lecture et statut | 200, 403 |
| `/admin/users`, `/admin/settings`, `/admin/audit-logs`, `/admin/newsletter` | Admin | Comptes, paramètres, journal | 200, 201, 403 |
| `GET /admin/dashboard` | Éditeur, Admin | Compteurs et traductions incomplètes | 200 |

Format d’erreur unique (filtre global) :

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "details": [{ "field": "email", "code": "isEmail" }],
  "path": "/api/v1/contact",
  "timestamp": "2026-12-20T10:00:00Z"
}
```

### Exemples de code de référence

DTO du formulaire de contact (règles du cahier § 9.3) :

```typescript
export class CreateContactDto {
  @Transform(({ value }) => value?.trim())
  @IsString() @Length(2, 150)
  nomComplet: string;

  @IsEmail() @MaxLength(254)
  email: string;

  @Transform(({ value }) => value?.trim())
  @IsString() @Length(2, 200)
  organisation: string;

  @Transform(({ value }) => value?.trim())
  @IsString() @IsNotEmpty() @MaxLength(5000) // longueur configurable
  message: string;

  @IsOptional() @IsEmpty() // honeypot : doit rester vide
  website?: string;
}
```

Contrôleur admin protégé par rôles :

```typescript
@Controller('admin/publications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminPublicationsController {
  constructor(private readonly service: PublicationsService) {}

  @Patch(':id/status')
  @Roles(Role.Admin, Role.Editor)
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStatusDto,
    @CurrentUser() user: AdminUser,
  ) {
    return this.service.changeStatus(id, dto.status, user);
  }

  @Put(':id/translations/:locale')
  @Roles(Role.Admin, Role.Editor, Role.Translator)
  upsertTranslation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locale', new ParseEnumPipe(Locale)) locale: Locale,
    @Body() dto: PublicationTranslationDto,
  ) {
    return this.service.upsertTranslation(id, locale, dto);
  }
}
```

### Schéma SQL de référence (extrait Supabase)

Le motif ci-dessous (contenu + traduction + RLS) se répète pour `pages`, `news`, `expertise_domains`, `services` et les autres tables du § 15.1.

```sql
create extension if not exists unaccent;

create type locale_t  as enum ('ht','fr','es','en');
create type status_t  as enum ('draft','review','published','archived');
create type pub_type_t as enum ('article_scientifique','rapport_technique',
  'etude_recherche','note_politique','guide_outil');

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (bucket in ('public-site-media','public-publications','private-editorial')),
  path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes int not null check (size_bytes > 0),
  alt_text text,
  owner_id uuid references admin_profiles(id),
  created_at timestamptz not null default now(),
  unique (bucket, path)
);

create table publications (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  type pub_type_t not null,
  publication_date date not null,
  authors text,
  doi text,
  license text,
  keywords text[] default '{}',
  cover_id uuid references media_assets(id) on delete set null,
  pdf_id uuid references media_assets(id) on delete restrict,
  sort_order int not null default 0,
  status status_t not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table publication_translations (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications(id) on delete cascade,
  locale locale_t not null,
  title text not null,
  summary text,
  description text,
  seo_title text,
  seo_description text,
  search_vector tsvector generated always as (
    to_tsvector('simple', unaccent(coalesce(title,'') || ' ' || coalesce(summary,'')))
  ) stored,
  unique (publication_id, locale)
);

create index on publications (status, publication_date desc);
create index on publications (type);
create index on publication_translations using gin (search_vector);

-- RLS : seconde barrière (NestJS utilise service_role côté serveur)
alter table publications enable row level security;
alter table publication_translations enable row level security;

create policy "lecture publique des publications publiées"
  on publications for select to anon
  using (status = 'published');

create policy "lecture publique des traductions publiées"
  on publication_translations for select to anon
  using (exists (select 1 from publications p
                 where p.id = publication_id and p.status = 'published'));

alter table contact_messages enable row level security;
-- aucune policy anon : aucun accès anonyme aux messages
```

Note technique : PostgreSQL n’a pas de dictionnaire créole. La configuration `simple` + `unaccent` traite les quatre langues de façon uniforme ; elle doit être testée avec des termes HT (ex. « sante » / « santé », « rechèch ») en recette (§ 20).

### Sécurité du backend

| Menace ou exigence | Mesure |
| --- | --- |
| Accès non autorisé à l’admin | JWT Supabase vérifié (JWKS), profil actif dans `admin_profiles`, refus par défaut |
| Élévation de privilèges | `RolesGuard` sur chaque route admin ; seul l’Admin gère les rôles |
| Fuite de secrets | `SUPABASE_SERVICE_ROLE_KEY`, SMTP, JWT uniquement dans les variables du serveur, jamais dans le bundle |
| Spam / abus | `@nestjs/throttler` (ex. 5 requêtes/min/IP sur `/contact`), honeypot, captcha à envisager |
| XSS | Assainissement des contenus riches à l’enregistrement (sanitize-html), CSP via Helmet |
| CORS | Origines limitées à la production et à la préproduction |
| Fichiers | Types MIME autorisés (images, PDF), taille max, PDF publics seulement après publication |
| Traçabilité | `audit_logs` sur connexion, publication, archivage, changement de rôle, sans contenu personnel des messages |
| Données de santé | Aucun champ médical ; mention sous le formulaire de ne pas envoyer de données médicales (§ 9.4) |

Variables d’environnement : `PORT`, `NODE_ENV`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_ISSUER`, `CORS_ORIGINS`, `THROTTLE_TTL`, `THROTTLE_LIMIT`, `CONTACT_MESSAGE_MAX`, `MAIL_HOST`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`, `LOG_LEVEL`.

## Analyse des menaces (Threat Modeling)

Les trois risques les plus élevés sont : la prise de contrôle d’un compte administrateur, l’exposition des tables privées par l’API REST automatique de Supabase si la RLS est mal configurée, et la publication de contenus de santé falsifiés au nom de l’institution. L’analyse suit la méthode STRIDE et s’appuie sur les deux cahiers (V1.0 § 10 et V2.0 § 17).

### Périmètre et hypothèses

- **Inclus** : site public React, espace `/admin`, API NestJS, Supabase (PostgreSQL, Auth, Storage), fournisseur e-mail, hébergement, DNS, pipeline de déploiement et sauvegardes.
- **Exclu** : données médicales, paiement, dossiers patients (hors périmètre des deux cahiers). Leur ajout futur imposerait une nouvelle analyse.
- **Hypothèses** : petite équipe (2 à 5 comptes admin), postes de travail parfois partagés, connexion Internet instable, adresse institutionnelle sur Gmail (`piwetsanteayiti@gmail.com`).

### Actifs à protéger

| Actif | Pourquoi il compte | Propriété principale |
| --- | --- | --- |
| Réputation et crédibilité scientifique | Une organisation de santé publique qui diffuse une fausse information perd ses partenaires | Intégrité |
| Comptes administrateurs | Donnent le pouvoir de publier au nom de l’institution | Confidentialité, intégrité |
| Clé `service_role` Supabase, secrets JWT, SMTP | Contournent toute la sécurité de la base | Confidentialité |
| Messages de contact et abonnés | Données personnelles des partenaires (nom, e-mail, organisation) | Confidentialité |
| Publications et PDF non publiés | Travaux de recherche avant validation | Confidentialité |
| Contenus publiés et PDF publics | Ce que voient les institutions et le public | Intégrité, disponibilité |
| Journal d’audit | Preuve de qui a fait quoi | Intégrité |
| Nom de domaine et DNS | Contrôle de l’adresse du site et des e-mails | Intégrité, disponibilité |
| Sauvegardes | Copie complète de la base, y compris les données personnelles | Confidentialité, disponibilité |

### Sources de menace

| Acteur | Motivation | Capacité |
| --- | --- | --- |
| Robot automatisé | Spam, recherche de failles connues, bourrage d’identifiants | Faible mais permanente |
| Hameçonneur opportuniste | Voler un compte Gmail ou admin pour fraude ou rançon | Moyenne |
| Hacktiviste ou défaceur | Nuire à l’image, déformer un message de santé publique | Moyenne |
| Usurpateur d’identité | Se faire passer pour l’institution ou le fondateur auprès de partenaires ou bailleurs | Moyenne |
| Initié malveillant ou négligent | Éditeur mécontent, compte partagé, erreur de manipulation | Élevée (accès légitime) |
| Attaquant de la chaîne logicielle | Paquet npm compromis injecté dans React ou NestJS | Variable |

### Diagramme de flux et frontières de confiance

```mermaid
flowchart LR
    subgraph TB0[Zone non fiable - Internet]
        V[Visiteur anonyme]
        BOT[Robots / attaquants]
    end
    subgraph TB1[Zone semi-fiable - postes de l'équipe]
        ADM[Éditeur / Admin\nnavigateur]
        MAILBOX[Boîte Gmail\ninstitutionnelle]
    end
    subgraph TB2[Zone hébergée - fournisseurs]
        CDN[CDN + React]
        API[API NestJS\nvalidation, rôles, rate limit]
        MAILP[Fournisseur e-mail]
    end
    subgraph TB3[Zone de confiance - Supabase]
        AUTH[Supabase Auth]
        PG[(PostgreSQL + RLS)]
        REST[API REST auto-générée\nPostgREST]
        ST[(Storage)]
    end
    subgraph TB4[Zone d'exploitation]
        GIT[Dépôt Git + CI/CD]
        BK[(Sauvegardes externes)]
        DNS[Registrar / DNS]
    end

    V -- F1 HTTPS lecture --> CDN
    V -- F2 POST contact --> API
    BOT -. F3 attaques directes .-> API
    BOT -. F4 clé anon publique .-> REST
    ADM -- F5 connexion --> AUTH
    ADM -- F6 JWT + contenus, fichiers --> API
    API -- F7 service_role --> PG
    API -- F8 upload --> ST
    V -- F9 PDF publics --> ST
    API -- F10 notification --> MAILP --> MAILBOX
    GIT -- F11 déploiement + secrets --> API
    PG -- F12 export chiffré --> BK
    DNS -. F13 résolution .-> CDN
```

Points de franchissement à surveiller : F2 et F3 (entrées non fiables vers l’API), **F4** (l’API REST de Supabase est joignable par quiconque connaît l’URL du projet et la clé anon, en contournant NestJS), F6 (actions privilégiées), F7 (clé qui ignore la RLS), F11 (secrets en transit dans la CI) et F13 (détournement du domaine).

### Menaces STRIDE, risques et contre-mesures

Risque = probabilité × impact, chacun noté de 1 (faible) à 3 (élevé). Score 6 ou 9 = **élevé**, 3 ou 4 = moyen, 1 ou 2 = faible. Les contre-mesures déjà prévues dans ce document sont reprises ; celles marquées « nouveau » sont ajoutées par cette analyse.

| ID | STRIDE | Menace | Flux / composant | P | I | Risque | Contre-mesures |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | Usurpation | Vol d’un compte admin par hameçonnage ou réutilisation de mot de passe | F5, Supabase Auth | 3 | 3 | **Élevé (9)** | Nouveau : MFA TOTP obligatoire pour tous les comptes admin ; mots de passe de 14 caractères minimum ; limitation des tentatives de connexion ; un compte nominatif par personne, aucun compte partagé |
| S2 | Usurpation | Prise de contrôle de la boîte Gmail institutionnelle, puis réinitialisation des comptes admin | Gmail, F10 | 2 | 3 | **Élevé (6)** | Nouveau : validation en deux étapes Gmail par application ou clé de sécurité, pas par SMS (risque d’échange de carte SIM) ; comptes admin sur des adresses individuelles, pas sur l’adresse partagée |
| S3 | Usurpation | Faux site ou faux e-mails au nom de Piwèt Santé Ayiti auprès des partenaires | DNS, e-mail | 2 | 2 | Moyen (4) | Nouveau : domaine propre avec SPF, DKIM et DMARC ; réservation des variantes proches du nom de domaine ; page « canaux officiels » dans le footer |
| T1 | Altération | Publication d’un contenu de santé faux ou déformé via un compte éditeur (volé ou malveillant) | F6, admin | 2 | 3 | **Élevé (6)** | Workflow « review » obligatoire pour publications et actualités (nouveau : rendre l’état review non optionnel) ; journal d’audit ; nouveau : historique des versions pour restaurer en un clic |
| T2 | Altération | XSS stocké via un contenu riche, un SVG ou un nom de fichier téléversé | F6, F8, React | 2 | 3 | **Élevé (6)** | Assainissement des contenus riches à l’enregistrement (liste blanche de balises) ; CSP stricte via Helmet ; nouveau : SVG interdits au téléversement (retirés de la contrainte `mime_type`) ; fichiers servis avec `Content-Disposition` et `X-Content-Type-Options: nosniff` |
| T3 | Altération | Écriture directe dans les tables via l’API REST Supabase, en contournant NestJS | F4, PostgREST | 2 | 3 | **Élevé (6)** | RLS activée sur 100 % des tables ; aucune politique INSERT/UPDATE/DELETE pour `anon` et `authenticated` ; nouveau : `REVOKE ALL` sur les tables privées pour ces rôles et test automatisé en CI qui échoue si une table n’a pas la RLS |
| T4 | Altération | Paquet npm compromis dans React ou NestJS | F11, CI | 2 | 3 | **Élevé (6)** | Nouveau : fichier de verrouillage versionné, `npm ci`, Dependabot ou Renovate, `npm audit` bloquant en CI pour les failles critiques, nombre de dépendances limité |
| T5 | Altération | PDF piégé distribué au public | F8, F9 | 1 | 2 | Faible (2) | Téléversement réservé aux admins ; nouveau : vérification des octets de signature du fichier (pas seulement l’extension), taille maximale 20 Mo, analyse antivirus optionnelle |
| R1 | Répudiation | Un éditeur nie avoir publié ou supprimé un contenu | Admin, audit | 2 | 2 | Moyen (4) | `audit_logs` sur publication, archivage, rôles ; nouveau : table en ajout seul (`REVOKE UPDATE, DELETE`), copie dans les sauvegardes |
| I1 | Divulgation | Lecture des messages de contact ou des abonnés via l’API REST Supabase | F4, PostgREST | 2 | 3 | **Élevé (6)** | Mêmes mesures que T3 ; nouveau : sortir les tables privées dans un schéma `private` non exposé par l’API REST |
| I2 | Divulgation | Fuite de la clé `service_role` (bundle React, Git, journaux, capture d’écran) | F7, F11 | 2 | 3 | **Élevé (6)** | Clé uniquement côté serveur ; nouveau : scan des secrets dans Git (gitleaks) en CI, procédure de rotation documentée et testée |
| I3 | Divulgation | Accès à un brouillon ou à un PDF non publié en devinant son URL | F9, API | 2 | 2 | Moyen (4) | Filtre `status = published` dans l’API et la RLS ; bucket `private-editorial` ; URL signées de courte durée ; chemins de fichiers en UUID |
| I4 | Divulgation | Vol du jeton de session admin par XSS | Navigateur admin | 2 | 3 | **Élevé (6)** | CSP ; jetons d’accès courts (1 h) avec rotation du jeton de rafraîchissement ; nouveau : déconnexion automatique après 30 min d’inactivité sur `/admin` |
| I5 | Divulgation | Sauvegardes ou exports lisibles par un tiers | F12 | 1 | 3 | Moyen (3) | Chiffrement des exports ; stockage privé ; clé détenue par deux personnes |
| I6 | Divulgation | Messages d’erreur révélant SQL, chemins ou versions | API | 2 | 1 | Faible (2) | Filtre global d’exceptions ; en-tête `X-Powered-By` supprimé |
| I7 | Divulgation | Injection de formule lors de l’export des messages vers un tableur | Admin | 1 | 2 | Faible (2) | Nouveau : préfixer par une apostrophe les cellules qui commencent par `=`, `+`, `-` ou `@` |
| D1 | Déni de service | Spam massif du formulaire de contact ou de l’infolettre (bombardement d’e-mails) | F2 | 3 | 2 | **Élevé (6)** | Limitation par IP, honeypot ; nouveau : captcha sans friction (ex. Cloudflare Turnstile) activable, double confirmation pour l’infolettre, plafond quotidien de notifications |
| D2 | Déni de service | Requêtes de recherche coûteuses répétées | F3, PostgreSQL | 2 | 2 | Moyen (4) | Limitation par IP ; nouveau : `q` limité à 100 caractères, `statement_timeout` de 3 s pour le rôle de l’API, cache des résultats |
| D3 | Déni de service | Saturation des quotas Supabase ou de l’hébergeur | Tous | 2 | 2 | Moyen (4) | CDN devant le site ; nouveau : alertes de consommation, limites de taille de fichier, plan de montée en charge |
| D4 | Déni de service | Perte de données (erreur humaine, compte compromis qui supprime tout) | PostgreSQL, Storage | 2 | 3 | **Élevé (6)** | Archivage au lieu de suppression ; sauvegardes 3-2-1 ; test de restauration mensuel |
| E1 | Élévation | Un éditeur ou traducteur modifie son rôle ou des champs interdits (affectation massive) | F6, API | 2 | 3 | **Élevé (6)** | `RolesGuard` ; nouveau : `ValidationPipe` avec `whitelist` et `forbidNonWhitelisted`, rôle toujours lu en base, jamais dans la requête |
| E2 | Élévation | Inscription libre sur Supabase Auth donnant un jeton valide | F5 | 2 | 3 | **Élevé (6)** | Nouveau : désactiver les inscriptions publiques ; comptes créés par invitation de l’Admin ; tout jeton sans `admin_profiles.is_active = true` est refusé |
| E3 | Élévation | Détournement du nom de domaine ou du DNS | F13 | 1 | 3 | Moyen (3) | Nouveau : MFA et verrou de transfert chez le registrar, renouvellement automatique, deux contacts administratifs |
| E4 | Élévation | Compromission du dépôt Git ou de la CI qui déploie du code piégé | F11 | 1 | 3 | Moyen (3) | Nouveau : branche principale protégée avec revue obligatoire, MFA sur GitHub, secrets par environnement, jetons de déploiement aux droits minimaux |

Correction apportée à ce document : la contrainte `mime_type` de la section « Contraintes d’intégrité » n’autorise plus `image/svg+xml` (menace T2).

### Synthèse des risques

Sur 24 menaces, 13 sont à risque élevé, 8 moyen et 3 faible avant contre-mesures. Les risques élevés se concentrent sur trois points : les comptes admin (S1, S2, E1, E2, I4), l’API REST de Supabase (T3, I1) et l’intégrité des contenus publiés (T1, T2, T4).

### Scénarios d’abus

**A1 — Fausse alerte sanitaire publiée au nom de l’institution.** Un attaquant envoie à un éditeur un faux e-mail « Supabase : session expirée », récupère son mot de passe, se connecte à `/admin` et publie une note de politique falsifiée. *Ce qui l’arrête* : le MFA bloque la connexion (S1) ; à défaut, le workflow de révision empêche la publication directe (T1) ; l’audit et l’historique des versions permettent de retrouver et restaurer en quelques minutes.

**A2 — Lecture des messages des partenaires sans passer par le site.** Un curieux trouve l’URL du projet Supabase et la clé anon dans le code JavaScript (elles y sont publiques par conception), puis appelle directement `/rest/v1/contact_messages`. *Ce qui l’arrête* : tables privées dans un schéma non exposé, RLS activée, droits révoqués (I1, T3) ; le test CI garantit qu’une migration future ne réouvre pas l’accès.

**A3 — Bombardement du formulaire de contact.** Un robot envoie 10 000 messages en une heure ; si les notifications sont activées, la boîte Gmail est saturée et les vrais partenaires sont perdus. *Ce qui l’arrête* : limitation par IP, honeypot, captcha activable et plafond quotidien de notifications (D1) ; les messages restent consultables dans `/admin`.

**A4 — Compte d’un ancien membre de l’équipe encore actif.** Un éditeur quitte l’organisation mais son compte reste ouvert. *Ce qui l’arrête* : procédure de départ (désactivation de `admin_profiles.is_active` le jour même) et revue trimestrielle des comptes ; tout jeton d’un compte inactif est refusé (E2).

### Risques résiduels acceptés

| Risque | Pourquoi il reste | Qui l’accepte |
| --- | --- | --- |
| Hameçonnage très ciblé malgré le MFA (vol de session en temps réel) | Aucune mesure technique ne l’élimine totalement | Direction exécutive, après formation de l’équipe |
| Indisponibilité d’un fournisseur (Supabase, hébergeur, CDN) | Dépendance à des services externes | Direction exécutive ; sauvegardes externes comme recours |
| Erreur scientifique dans un document légitime | Relève de la validation éditoriale, pas de la sécurité | Comités techniques |

### Tests de sécurité à intégrer à la recette

| Test | Menaces couvertes | Quand |
| --- | --- | --- |
| Script CI : toute table du schéma `public` a la RLS activée ; aucune table privée n’est lisible avec la clé anon | T3, I1 | À chaque migration |
| Scan des secrets (gitleaks) et des dépendances (`npm audit`) | I2, T4 | À chaque push |
| Tests e2e d’autorisation : un Traducteur reçoit 403 sur publication, rôles et paramètres ; un jeton expiré reçoit 401 | E1, E2 | À chaque push |
| Envoi de charges XSS dans les contenus riches et les noms de fichiers ; téléversement d’un SVG et d’un faux PDF | T2, T5 | Avant chaque version |
| Test de charge du formulaire et de la recherche (ex. 100 requêtes/min depuis une IP) | D1, D2 | Avant la mise en ligne |
| Analyse dynamique automatisée (ex. OWASP ZAP en mode base) sur la préproduction | T2, I6, en-têtes | Avant la mise en ligne, puis trimestrielle |
| Test de restauration de sauvegarde | D4, I5 | Mensuel |
| Revue des comptes admin et des journaux d’audit | S1, R1, A4 | Trimestrielle |

### Plan d’action par phase du projet

| Phase (cahier V2.0 § 21.2) | Mesures de sécurité à livrer |
| --- | --- |
| 1. Cadrage | Choisir le domaine propre et le registrar ; décider MFA obligatoire et workflow de révision ; nommer les personnes habilitées |
| 2. Conception | Schéma `private` pour les données personnelles ; liste des types de fichiers autorisés ; politique CSP ; politique de conservation |
| 3. Socle technique | RLS + `REVOKE` + test CI ; inscriptions Supabase désactivées ; secrets en variables d’environnement ; branche protégée ; scan des secrets et dépendances |
| 4. Frontend + API | `ValidationPipe` strict ; assainissement HTML ; rate limiting ; honeypot ; filtre d’erreurs ; en-têtes Helmet |
| 5. Administration | MFA TOTP ; déconnexion après inactivité ; audit en ajout seul ; historique des versions ; export CSV sécurisé |
| 6. Recette + lancement | Tests de ce tableau ; SPF/DKIM/DMARC ; alertes de quotas ; sauvegardes chiffrées testées ; formation de l’équipe à l’hameçonnage |

Cette analyse est à revoir à chaque ajout de fonction (infolettre activée, nouveau rôle, nouvelle intégration) et au moins une fois par an.

## Points à valider avant le développement

Ces choix de conception dépendent de décisions encore ouvertes dans le cahier (§ 22) ; chacun change un élément précis des modèles ci-dessus.

| Décision | Élément de conception touché |
| --- | --- |
| Langue par défaut HT ou FR | Redirection de `/` vers `/:locale`, valeur de `site_settings.langue_defaut` |
| Workflow « review » activé ou non | Transitions du diagramme d’états, droits du Traducteur |
| Infolettre activée | `NewsletterModule`, table `newsletter_subscribers`, fournisseur e-mail |
| Notification e-mail sur nouveau message | Étape optionnelle de la séquence S1, variables `MAIL_*` |
| Menu groupé ou séparé (Recherche/Publications, Partenariats/Contact) | Navigation uniquement ; les routes restent séparées |
| Hébergeur frontend et API | Diagramme de déploiement, région Supabase |
| Durée de conservation des messages | Transition « archive → purge », tâche planifiée |
| Slugs traduits ou uniques | Contrainte `unique` sur `slug` seul ou sur `(slug, locale)` |

Ordre de mise en œuvre conseillé (phases 3 à 5 du cahier) :

1. Migrations Supabase dans cet ordre : types, `admin_profiles`, `media_assets`, contenus + traductions, `contact_messages`, `audit_logs`, policies RLS, seed (9 domaines, 8 services).
2. Socle NestJS : Config, Database, Auth, filtres et pipes globaux, Health.
3. Modules publics en lecture, puis Contact et Search.
4. Frontend public React branché sur l’API, avec i18n et SEO.
5. AdminModule et espace `/admin`, puis Audit et Media.
6. Recette selon le § 20 (fonctionnel, sécurité, responsive à 1440/1024/768/390/360 px, multilingue).
