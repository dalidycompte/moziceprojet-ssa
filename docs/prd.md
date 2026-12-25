# Document d'exigences

## 1. Présentation de l'application

### 1.1 Nom de l'application
Mozice

### 1.2 Description
Mozice est une plateforme web SaaS multiservices de mise en relation entre clients et professionnels au Congo, couvrant quatre secteurs d'activité : hôtels, appartements en location, restaurants et location de véhicules. La plateforme comprend un espace public de recherche, de consultation et de tarification, un espace dédié aux professionnels pour gérer leurs annonces et leur activité, ainsi qu'un espace super administrateur pour la modération, la gestion des utilisateurs, des villes/quartiers et de la monétisation.

## 2. Utilisateurs et cas d'usage

### 2.1 Utilisateurs cibles
- **Visiteurs grand public** : Personnes recherchant des hébergements, restaurants ou véhicules au Congo, souhaitant sauvegarder des annonces en favoris sans compte, contacter des prestataires, calculer un itinéraire ou déposer un avis.
- **Professionnels partenaires** : Établissements et prestataires des 4 secteurs souhaitant publier des annonces avec sauvegarde automatique de brouillons, importer des photos et vidéos courtes (maximum 5 minutes) depuis leur appareil, localiser automatiquement leur établissement, recevoir des contacts directs (WhatsApp/téléphone) et suivre leurs performances.
- **Super Administrateur** : Gestionnaire global de la plateforme assurant la modération des annonces et avis, la configuration financière (durée d'essai, mode gratuit/payant, formules d'abonnement) et la gestion du référentiel géographique.

### 2.2 Cas d'usage principaux
- Rechercher un service par catégorie, ville, quartier dynamique et critères spécifiques.
- Ajouter ou retirer des annonces des favoris en un clic sans créer de compte, avec persistance sur l'appareil.
- Consulter une fiche détaillée, afficher le tracé de l'itinéraire sur carte interactive intégrée et initier un contact WhatsApp.
- Découvrir les formules d'abonnement sur la page publique des tarifs.
- Publier un avis sans création de compte utilisateur, soumis à modération.
- Inscrire un compte professionnel via un formulaire compact et élégant, bénéficier d'une période d'essai gratuit.
- Créer et éditer des annonces professionnelles avec sauvegarde automatique continue des saisies, contrôle de taille des images (2 Mo) et de durée des vidéos (5 minutes max), et géolocalisation automatique sur site.
- Modérer les annonces et avis, configurer les paramètres de tarification et administrer les villes et quartiers.

## 3. Arborescence et spécifications fonctionnelles

### 3.1 Arborescence des pages

```
Mozice (Application Web)
├── Espace Public
│   ├── Page d'accueil (/)
│   ├── Pages de catégories (/hotels, /apartments, /restaurants, /cars)
│   ├── Page À proximité (/nearby)
│   ├── Page Favoris (/favorites)
│   ├── Page Tarifs (/pricing)
│   ├── Page Détail d'annonce (/listing/:id)
│   ├── Page Fiche établissement (/business/:id)
│   ├── Page Vidéos (/videos)
│   └── Pages Légales (/legal)
├── Authentification
│   ├── Connexion (/login)
│   ├── Inscription Professionnelle (/register)
│   └── Mot de passe oublié (/forgot-password)
├── Espace Professionnel (/pro)
│   ├── Tableau de bord / Vue d'ensemble
│   ├── Profil établissement
│   ├── Gestion des annonces (Liste & Formulaire CRUD avec sauvegarde automatique)
│   ├── Galerie photos & vidéos
│   ├── Messagerie interne
│   ├── Avis clients & Réponses
│   ├── Statistiques
│   ├── Abonnement & Paiements
│   ├── Notifications
│   └── Paramètres & Sécurité
└── Espace Super Administrateur (/admin)
    ├── Tableau de bord & Statistiques globales
    ├── Gestion des utilisateurs
    ├── Gestion des établissements & Modération des annonces
    ├── Modération des avis clients
    ├── Gestion des abonnements & Paiements
    ├── Référentiel Villes et Quartiers
    ├── Notifications
    └── Paramètres généraux & Sécurité
```

### 3.2 Spécifications fonctionnelles par page

#### 3.2.1 Espace Public

- **Page d'accueil (/)**
  - En-tête avec logo officiel Mozice, liens de navigation vers les catégories, la page de tarifs, le raccourci vers les favoris et les accès connexion/inscription.
  - Moteur de recherche principal par onglets : Hôtels, Appartements, Restaurants, Voitures.
  - Champs de filtrage : Destination (sélection de ville), Quartier dynamique (alimenté selon la ville choisie), mot-clé libre et géolocalisation.
  - Blocs de présentation sectorielle affichant les compteurs dynamiques d'annonces par secteur.
  - Carrousels thématiques : Annonces sponsorisées, Annonces récentes, Annonces vérifiées, équipées de l'icône de cœur pour l'ajout direct aux favoris.
  - Section de présentation des vidéos courtes avec redirection vers la page dédiée.
  - Bandeau d'appel à l'action pour les professionnels mettant en avant l'offre d'essai gratuit et le lien vers la page de tarifs.

- **Pages de catégories (/hotels, /apartments, /restaurants, /cars)**
  - Filtrage multicritère : Ville, quartier dynamique, tranche de prix, note moyenne, équipements et filtres métier.
  - Tri des résultats par pertinence, prix (croissant/décroissant) et note des avis.
  - Cartes d'annonces avec icône de cœur permettant l'ajout/retrait immédiat en favoris en un seul clic.
  - Génération dynamique des balises méta SEO par page.

- **Page À proximité (/nearby)**
  - Détection de la position du visiteur ou saisie d'un point géographique.
  - Affichage des annonces environnantes sur liste et carte interactive, avec action favoris rapide.

- **Page Favoris (/favorites)**
  - Consultation de la liste des annonces sauvegardées par le visiteur sans compte requis.
  - Données de favoris conservées sur l'appareil du visiteur pour persister entre les visites.
  - Retrait d'une annonce de la liste en un clic via l'icône de cœur.
  - Accès direct à la fiche de chaque annonce favorite.

- **Page Tarifs (/pricing)**
  - Présentation des offres d'abonnement professionnel (formule mensuelle et formule annuelle).
  - Tableau comparatif des fonctionnalités incluses par formule.
  - Mise en avant de la période d'essai gratuit sans engagement initial.
  - Liens directs vers la page d'inscription professionnelle (/register) et de connexion (/login).

- **Page Détail d'annonce (/listing/:id)**
  - Galerie d'images avec affichage agrandi (lightbox).
  - Bouton d'ajout/retrait aux favoris sous forme de cœur interactif visible en en-tête de fiche.
  - Informations complètes : titre, description détaillée, localisation, tarifs, liste des équipements.
  - Spécificités sectorielles (horaires, menus, options de véhicules).
  - Lecteur vidéo intégré pour les annonces disposant d'une vidéo importée (durée maximale de 5 minutes).
  - Bouton officiel WhatsApp pour amorcer un échange direct.
  - Bouton unique « Itinéraire » : calcul et affichage direct du tracé sur la carte interactive intégrée, sans redirection externe.
  - Formulaire de dépôt d'avis sans obligation de compte, avec validation et soumission en modération.

- **Page Fiche établissement (/business/:id)**
  - Présentation de l'établissement, coordonnées, liste de ses annonces actives et avis consolidés.

- **Page Vidéos (/videos)**
  - Fil vertical immersif avec défilement fluide.
  - Lecteur de vidéos courtes (<= 5 minutes) importées par les professionnels avec compteurs de mentions « j'aime », commentaires et partages.
  - Accès direct à la fiche de l'annonce associée depuis la vidéo.

- **Pages Légales (/legal)**
  - Consultation des conditions générales d'utilisation, mentions légales et politique de confidentialité.

#### 3.2.2 Authentification

- **Page de connexion (/login)**
  - Logo officiel Mozice centré en haut sur fond clair.
  - Carte centrale blanche arrondie avec ombre douce et filet supérieur vert (#0E9F6E).
  - Pastille badge « ESPACE PROFESSIONNEL » avec indicateur visuel vert.
  - Titre « Connexion » centré et sous-titre explicatif.
  - Champs adresse e-mail et mot de passe avec masquage/affichage et lien mot de passe oublié.
  - Bouton d'action pleine largeur vert « Se connecter → ».
  - Ligne de réassurance inférieure et liens vers l'inscription et les tarifs.
  - Verrouillage temporaire du compte après 5 tentatives infructueuses consécutives.
  - Compte Super Administrateur par défaut : immocongo@idriss.com.

- **Page d'inscription professionnelle (/register)**
  - Structure encadrée élégante et soignée avec bordure fine et discrète délimitant le formulaire.
  - Typographie compacte et moderne avec taille de police optimisée garantissant une parfaite lisibilité sans encombrement visuel.
  - Espacements, marges et dimensions de champs réduits pour une ergonomie condensée.
  - Adaptation responsive complète assurant un affichage optimal sur smartphones et grands écrans.
  - Formulaire structuré en sections : Identité, Coordonnées (ville, téléphone, e-mail), Sécurité (mot de passe, question/réponse secrète, phrase de sécurité), Activité (secteur principal).
  - Rappel des conditions de l'offre d'essai gratuit et lien vers la page de tarifs.

- **Page Mot de passe oublié (/forgot-password)**
  - Saisie de l'adresse e-mail associée au compte pour envoi d'un lien sécurisé de réinitialisation.

#### 3.2.3 Espace Professionnel (/pro)

- **Tableau de bord / Vue d'ensemble**
  - Indicateurs clés de performance (KPI) : vues, clics WhatsApp, clics téléphone, messages, avis.
  - Statut de l'abonnement et date d'expiration de l'essai gratuit.

- **Profil établissement**
  - Édition des informations professionnelles, logo, coordonnées, description et horaires.
  - Détection automatique des coordonnées géographiques par déclenchement du capteur de position de l'appareil sur site.
  - Sauvegarde automatique en continu des informations saisies dans le profil.

- **Gestion des annonces (Création et Modification avec sauvegarde automatique)**
  - Tableau de bord CRUD des annonces avec statuts : Brouillon, En attente, Publiée, Rejetée, Suspendue, Expirée.
  - Système de sauvegarde automatique en arrière-plan : enregistrement instantané des champs (titre, description, prix, coordonnées, attributs métier) au fil de la saisie.
  - Indicateur visuel discret signalant l'état de sauvegarde du formulaire (« Enregistrement... », « Brouillon enregistré »).
  - Récupération automatique du brouillon non publié lors de la réouverture du formulaire après rechargement, fermeture accidentelle ou perte de connexion.
  - Module de téléversement d'images : contrôle strict de la taille unitaire (limite maximale de 2 Mo par image). Blocage immédiat de tout fichier excédentaire avec affichage d'un avertissement clair.
  - Module d'ajout de vidéo : sélection et importation exclusive depuis la galerie ou le stockage local de l'appareil, vérification automatique de la durée (durée maximale de 5 minutes), blocage des vidéos excédant 5 minutes, et zone de prévisualisation vidéo intégrée avant enregistrement.
  - Module de géolocalisation automatique : capture de la position géographique actuelle sur site, enregistrement automatique de la latitude et de la longitude.

- **Galerie photos & vidéos**
  - Gestion centralisée des médias téléversés (images <= 2 Mo et vidéos <= 5 min) et association aux annonces.

- **Messagerie interne**
  - Consultation et réponse aux messages reçus via la plateforme.

- **Avis clients**
  - Consultation des avis déposés sur ses annonces et formulaire de réponse professionnelle.

- **Statistiques**
  - Données d'audience détaillées par annonce et par période.

- **Abonnement & Paiements**
  - Suivi de la formule active (mensuelle/annuelle), historique des factures et options de renouvellement.

- **Notifications & Paramètres**
  - Centre de notifications et gestion des options de sécurité du compte.

#### 3.2.4 Espace Super Administrateur (/admin)

- **Tableau de bord & Statistiques globales**
  - Statistiques de fréquentation, répartition des annonces par secteur, volume d'utilisateurs, revenus.

- **Gestion des utilisateurs**
  - Liste complète des comptes avec actions : activation, désactivation, suspension, suppression.

- **Gestion des établissements & Modération des annonces**
  - Flux des annonces en attente : validation, rejet avec motif obligatoire, vérification des médias (taille images, durée vidéo <= 5 min) et attribution du badge « Vérifié ».

- **Modération des avis clients**
  - Liste des avis soumis hors-ligne : approbation pour publication publique ou suppression/rejet.

- **Gestion des abonnements & Tarifs**
  - Commutateur global « Mode gratuit » / « Mode payant ».
  - Configuration de la durée de l'essai gratuit en jours.
  - Configuration des montants des formules d'abonnement (mensuel / annuel).

- **Référentiel Villes et Quartiers**
  - Interface CRUD de gestion des villes du Congo et des quartiers rattachés.

- **Paramètres généraux & Sécurité**
  - Configuration globale de la plateforme, gestion des administrateurs et journal d'audit.

## 4. Règles métier et logique centrale

### 4.1 Gestion des favoris sans authentification
- Tout visiteur peut ajouter ou retirer n'importe quelle annonce de ses favoris en cliquant sur l'icône de cœur, sans obligation de création de compte ni de connexion.
- Les identifiants des annonces favorites sont conservés sur l'appareil du visiteur de manière persistante.
- Le changement d'état (favori actif/inactif) est répercuté immédiatement sur l'interface.

### 4.2 Limitation et contrôle de la durée des vidéos
- Les vidéos associées aux annonces doivent provenir exclusivement de la sélection locale sur l'appareil (galerie ou stockage de fichiers).
- La durée de chaque vidéo sélectionnée est mesurée automatiquement avant validation : elle ne doit pas excéder 5 minutes (300 secondes).
- Si la durée dépasse 5 minutes, le téléversement est bloqué et un message d'avertissement explicite est affiché.
- Une prévisualisation vidéo est fournie à l'utilisateur avant la validation de son formulaire.

### 4.3 Sauvegarde automatique des formulaires et reprise de brouillon
- Les données saisies dans les formulaires de création et de modification d'annonces sont sauvegardées automatiquement au fur et à mesure de la saisie.
- En cas de fermeture de page, de rechargement accidentel ou de perte temporaire de connexion, les données textuelles, numériques et les sélections sont conservées.
- À la réouverture du formulaire, les données du brouillon non finalisé sont automatiquement restaurées sans nécessiter de ressaisie totale.
- Un indicateur discret confirme en temps réel l'état d'enregistrement de la saisie.

### 4.4 Contrôle du poids des images d'annonces
- Chaque image téléversée fait l'objet d'une vérification de taille avant enregistrement.
- Si la taille du fichier dépasse 2 Mo, l'importation est bloquée et un message explicite informe l'utilisateur.

### 4.5 Géolocalisation obligatoire sur site
- L'enregistrement des coordonnées géographiques repose sur la détection automatique de la position physique de l'appareil au moment de la saisie.
- La latitude et la longitude sont extraites directement du service de localisation de l'appareil.
- La saisie textuelle manuelle directe des coordonnées est désactivée.

### 4.6 Modération des avis sans authentification
- Tout visiteur peut déposer un avis sans créer de compte.
- L'avis soumis prend le statut « En attente de modération » et reste masqué publiquement jusqu'à validation par l'administrateur.

### 4.7 Gestion de l'itinéraire sur carte intégrée
- Chaque page de détail d'annonce comporte un unique bouton d'itinéraire.
- Le clic calcule le tracé entre la position détectée du visiteur et l'établissement, et affiche le parcours directement sur la carte interactive intégrée sans redirection externe.

### 4.8 Période d'essai, modes d'exploitation et page de tarifs
- La durée de l'essai gratuit est paramétrable en jours dans l'espace administrateur.
- À l'inscription, la date d'expiration est calculée : Date courante + Durée d'essai configurée.
- En « Mode gratuit », les annonces approuvées restent actives et visibles sans blocage.
- En « Mode payant », à l'expiration de l'essai sans souscription, le statut des annonces passe automatiquement à « Suspendue ».

### 4.9 Référentiel géographique dynamique
- La sélection d'un quartier est obligatoirement dépendante de la ville sélectionnée au préalable dans tous les filtres et formulaires.

## 5. Gestion des exceptions et cas limites

| Situation d'exception | Comportement attendu |
| :--- | :--- |
| Sélection d'une vidéo dépassant 5 minutes de durée | Bloquer le chargement du fichier et afficher le message : « La durée de la vidéo ne doit pas dépasser 5 minutes. » |
| Tentative d'import d'une image dépassant 2 Mo | Bloquer immédiatement le téléversement et afficher le message : « La taille de l'image ne doit pas dépasser 2 Mo. » |
| Perte temporaire de connexion pendant la saisie d'une annonce | Conserver les données saisies localement, afficher l'indicateur d'enregistrement en attente, et synchroniser dès le rétablissement du réseau. |
| Refus d'autorisation ou indisponibilité du capteur de géolocalisation lors de la capture de position de l'établissement | Afficher un message invitant à autoriser l'accès à la position et à vérifier l'activation du service de localisation de l'appareil. |
| Format vidéo non supporté lors de la sélection depuis la galerie | Bloquer la sélection et afficher un message invitant à choisir un fichier vidéo valide. |
| 5 échecs de connexion consécutifs sur un compte | Verrouiller le compte temporairement et afficher un message invitant à réinitialiser le mot de passe. |
| Refus de géolocalisation par le navigateur d'un visiteur lors de la recherche à proximité ou de l'itinéraire | Afficher un message explicatif et proposer la sélection manuelle d'une ville/quartier ou la saisie d'un point de départ. |
| Rejet d'une annonce par l'administrateur sans motif | Bloquer l'action de rejet tant qu'un motif textuel explicatif n'a pas été renseigné. |
| Modification de la ville d'une annonce contenant un quartier déjà sélectionné | Réinitialiser le champ quartier et charger la liste des quartiers correspondant à la nouvelle ville. |
| Expiration de l'essai professionnel en mode payant | Basculer automatiquement les annonces publiées en statut « Suspendue » et restreindre les actions de publication. |

## 6. Critères d'acceptation

1. Le visiteur peut ajouter ou retirer des annonces de ses favoris en un seul clic via l'icône de cœur sans avoir besoin de créer de compte ou de se connecter, et retrouver ses favoris lors de visites ultérieures sur le même appareil.
2. Le formulaire de création/modification d'annonce sauvegarde automatiquement les champs saisis en continu et restaure l'ensemble des données saisies en cas de rechargement ou de fermeture inopinée de la page.
3. Toute vidéo importée depuis la galerie dont la durée dépasse 5 minutes est bloquée avec un message d'avertissement explicite, et les vidéos de 5 minutes ou moins sont acceptées avec prévisualisation disponible.
4. Toute image dépassant 2 Mo est bloquée avec un message d'avertissement explicite lors du téléversement.
5. La page d'inscription professionnelle présente un encadrement soigné, une typographie compacte lisible et des espacements réduits parfaitement adaptés aux écrans mobiles et de bureau.
6. L'enregistrement de la position de l'établissement s'effectue via la détection automatique de la position physique de l'appareil sur place, sans saisie manuelle des coordonnées géographiques.
7. Un visiteur non authentifié peut soumettre un avis qui est enregistré en attente de modération, puis rendu visible publiquement après validation administrative.
8. La page de détail d'une annonce permet le contact direct via le bouton officiel WhatsApp et trace l'itinéraire sur la carte intégrée via un bouton unique sans redirection externe.
9. Le super administrateur peut modifier la durée d'essai gratuit, activer ou désactiver le mode payant global, modérer les annonces et avis, et administrer le référentiel des villes et quartiers du Congo.

## 7. Fonctionnalités non incluses dans cette version

- Système de réservation et de paiement en ligne direct entre clients et prestataires.
- Module de visioconférence ou d'appels vocaux intégrés dans la messagerie.
- Éditeur et compresseur vidéo avancé intégré au navigateur.
- Passerelles de facturation automatique récurrente par prélèvement bancaire SEPA.