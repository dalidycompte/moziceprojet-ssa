# Mozice

Plateforme web de mise en relation entre voyageurs et professionnels du tourisme au Congo : **hôtels**, **appartements**, **restaurants** et **location de voitures**.

Le site comprend un espace public de recherche et de consultation, un espace professionnel de gestion des annonces et un espace super administrateur de modération et de configuration.

---

## Sommaire

- [Aperçu fonctionnel](#aperçu-fonctionnel)
- [Stack technique](#stack-technique)
- [Prérequis](#prérequis)
- [Installation](#installation)
- [Variables d'environnement](#variables-denvironnement)
- [Configuration Supabase](#configuration-supabase)
- [Scripts disponibles](#scripts-disponibles)
- [Structure du projet](#structure-du-projet)
- [Déploiement](#déploiement)
- [Sécurité](#sécurité)
- [Comptes et rôles](#comptes-et-rôles)

---

## Aperçu fonctionnel

### Espace public

- Recherche par onglets (hôtels, appartements, restaurants, voitures) avec filtres ville, quartier, prix, note et équipements.
- Fiche d'annonce avec galerie photo, lecteur vidéo, avis clients, bouton WhatsApp et itinéraire tracé sur carte intégrée.
- **Favoris sans compte** : un clic sur le cœur enregistre l'annonce sur l'appareil du visiteur, sans inscription.
- Fil vidéo vertical avec mentions « j'aime », commentaires et partages.
- Page de tarifs publique avec formules mensuelles et annuelles.
- Dépôt d'avis sans compte, soumis à modération.

### Espace professionnel

- Tableau de bord avec indicateurs de visibilité et statut de l'abonnement.
- Création et modification d'annonces avec **sauvegarde automatique** des saisies et restauration des brouillons.
- Import d'images limité à **2 Mo par image** et de vidéos limitées à **5 minutes** et **50 Mo**, avec prévisualisation.
- **Géolocalisation automatique** de l'établissement via le capteur de l'appareil.
- Messagerie, avis clients, statistiques, abonnement, notifications et sécurité.

### Espace super administrateur

- Modération des annonces et des avis.
- Gestion des utilisateurs, des établissements et du référentiel villes / quartiers.
- Configuration du mode gratuit ou payant, de la durée d'essai et des formules d'abonnement.

---

## Stack technique

| Domaine | Technologie |
| --- | --- |
| Interface | React 18, TypeScript, Vite |
| Style | Tailwind CSS, shadcn/ui, lucide-react |
| Routage | React Router 7 |
| Formulaires | React Hook Form, Zod |
| Données | Supabase (PostgreSQL, Auth, Storage, RLS) |
| Notifications | Sonner |
| Graphiques | Recharts |

---

## Prérequis

- **Node.js** 20 ou supérieur
- **pnpm** 9 ou supérieur (`npm install -g pnpm`)
- Un projet **Supabase** (gratuit) : [supabase.com](https://supabase.com)
- La CLI Supabase : `npm install -g supabase`

---

## Installation

```bash
# 1. Récupérer le code
git clone https://github.com/votre-compte/mozice.git
cd mozice

# 2. Installer les dépendances
pnpm install

# 3. Créer le fichier d'environnement
cp .env.example .env
# puis renseigner les valeurs décrites ci-dessous

# 4. Lancer le serveur de développement
pnpm dev
```

L'application est disponible sur `http://localhost:5173`.

---

## Variables d'environnement

Toutes les variables sont préfixées par `VITE_` pour être exposées au navigateur. Elles se trouvent dans **Supabase > Project Settings > API**.

| Variable | Description | Obligatoire |
| --- | --- | --- |
| `VITE_APP_ID` | Identifiant de l'application | Oui |
| `VITE_SUPABASE_URL` | URL du projet Supabase | Oui |
| `VITE_SUPABASE_ANON_KEY` | Clé publique `anon` | Oui |
| `SUPABASE_PROJECT_ID` | Référence du projet pour la CLI | Oui |

> **Important** : la clé `anon` est publique par conception. La sécurité des données repose entièrement sur les politiques **RLS** décrites ci-dessous. La clé `service_role` ne doit **jamais** être placée dans le frontend ni commitée.

---

## Configuration Supabase

### 1. Créer le projet

Créez un projet sur [supabase.com](https://supabase.com), puis récupérez l'URL et la clé `anon` dans **Project Settings > API**.

### 2. Lier le projet en local

```bash
supabase login
supabase link --project-ref votre-project-ref
```

### 3. Appliquer le schéma de base de données

Les migrations se trouvent dans `supabase/migrations/`. Elles créent les tables, les énumérations, les index, les déclencheurs et les politiques RLS.

```bash
supabase db push
```

### 4. Créer les buckets de stockage

| Bucket | Visibilité | Taille maximale | Types autorisés |
| --- | --- | --- | --- |
| `images` | Public | 2 Mo | `image/png`, `image/jpeg`, `image/webp` |
| `videos` | Public | 50 Mo | `video/mp4`, `video/webm`, `video/quicktime` |

```bash
supabase seed buckets
```

Les politiques d'écriture limitent chaque utilisateur à son propre dossier (`auth.uid()`), la lecture publique restant ouverte.

### 5. Générer les types TypeScript

```bash
supabase gen types typescript --linked > src/types/database.types.ts
```

### 6. Créer le compte super administrateur

1. Inscrivez-vous depuis la page `/register` avec l'adresse e-mail souhaitée.
2. Dans le tableau de bord Supabase, ouvrez la table `profiles` et passez la colonne `role` à `admin` pour ce compte.

---

## Scripts disponibles

| Commande | Description |
| --- | --- |
| `pnpm dev` | Serveur de développement |
| `pnpm build` | Compilation de production |
| `pnpm preview` | Prévisualisation du build |
| `pnpm lint` | Vérification complète (types, lint, build, taille) |

---

## Structure du projet

```
mozice/
├── public/                  # Fichiers statiques (logo, favicon, images)
├── src/
│   ├── components/
│   │   ├── common/          # Composants réutilisables (logo, uploaders, indicateurs)
│   │   ├── layouts/         # PublicLayout, DashboardLayout, ProShell, AdminShell
│   │   ├── public/          # Composants de l'espace public (cartes, galerie)
│   │   └── ui/              # Composants shadcn/ui
│   ├── contexts/            # AuthContext (session et profil)
│   ├── hooks/               # Hooks métier (géolocalisation, brouillons)
│   ├── lib/                 # Utilitaires (formatage, favoris, constantes)
│   ├── pages/
│   │   ├── admin/           # Espace super administrateur
│   │   ├── auth/            # Connexion, inscription, mot de passe oublié
│   │   ├── pro/             # Espace professionnel
│   │   └── public/          # Accueil, recherche, fiche, favoris, tarifs
│   ├── services/            # Accès aux données Supabase (api.ts)
│   ├── types/               # Types générés et alias métier
│   ├── App.tsx              # Routage principal
│   ├── index.css            # Jetons de design et styles globaux
│   └── routes.tsx           # Déclaration des routes
├── supabase/
│   ├── migrations/          # Schéma, RLS, données de référence
│   └── config.toml          # Configuration des buckets et de l'authentification
├── .env.example             # Modèle de variables d'environnement
├── tailwind.config.js       # Jetons de thème
└── README.md
```

---

## Déploiement

### 1. Publier le code sur GitHub

```bash
git init
git add .
git commit -m "Mozice — version initiale"
git branch -M main
git remote add origin https://github.com/votre-compte/mozice.git
git push -u origin main
```

Le fichier `.gitignore` exclut déjà `node_modules`, `dist` et `.env` : aucun secret n'est publié.

### 2. Héberger le site

**Vercel**

1. Importez le dépôt GitHub sur [vercel.com](https://vercel.com).
2. Framework preset : **Vite**.
3. Build command : `pnpm build` — Output directory : `dist`.
4. Ajoutez les variables d'environnement (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ID`).
5. Déployez.

**Netlify**

1. Importez le dépôt sur [netlify.com](https://netlify.com).
2. Build command : `pnpm build` — Publish directory : `dist`.
3. Ajoutez les mêmes variables d'environnement.

### 3. Redirection des routes

L'application utilise React Router : configurez une redirection de toutes les requêtes vers `index.html` (fichier `vercel.json` ou `_redirects` selon l'hébergeur).

### 4. Domaine personnalisé

Ajoutez votre domaine dans les réglages de l'hébergeur, puis déclarez-le dans **Supabase > Authentication > URL Configuration** (Site URL et Redirect URLs).

---

## Sécurité

- **RLS activé sur toutes les tables** : chaque politique limite la lecture et l'écriture selon le rôle et la propriété des données.
- **Aucune clé secrète dans le code** : seule la clé publique `anon` est utilisée côté navigateur.
- **Stockage cloisonné** : chaque utilisateur écrit uniquement dans son dossier `auth.uid()`.
- **Validation des fichiers** : images limitées à 2 Mo, vidéos à 5 minutes et 50 Mo, contrôle effectué côté client et côté bucket.
- **Verrouillage de connexion** : 5 tentatives échouées bloquent temporairement le compte.
- **Mots de passe** : hachés par Supabase Auth, jamais stockés en clair.
- **Avis et messages anonymes** : soumis à modération et à limitation de débit.

---

## Comptes et rôles

| Rôle | Accès |
| --- | --- |
| Visiteur | Recherche, fiches, favoris locaux, avis, contact WhatsApp |
| Professionnel | Espace `/pro` : annonces, médias, messages, avis, statistiques, abonnement |
| Super administrateur | Espace `/admin` : modération, utilisateurs, tarifs, villes et quartiers |

---

## Support

Pour toute question technique, ouvrez une issue sur le dépôt GitHub du projet.
