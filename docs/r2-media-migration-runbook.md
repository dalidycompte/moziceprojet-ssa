# Mozice Pro — runbook de migration des médias vers Cloudflare R2

## État et garde-fous

**Important : les étapes historiques d’audit détaillé, de copie vers R2 et de mise à jour des références Supabase ci-dessous sont hors périmètre et ne doivent pas être exécutées pour cette mise en production.** Seuls les nouveaux médias publiés utilisent R2; les images/vidéos existantes et leurs références restent sur Supabase. Le SQL de contrôle déjà appliqué n’a pas copié ni modifié de média.

La migration SQL de contrôle des références a été appliquée au projet Supabase `quvckpanhylwkrjilkoi` sous la version `20261230194603`. Aucun objet historique n’a été copié et aucune référence Supabase n’a été modifiée; les médias existants restent sur Supabase. Le bucket `mozice-pro-media` existe. L’utilisateur a refusé l’achat de `mozice.com` et a approuvé les sous-domaines gratuits Cloudflare pour la production : `pub-9216d13c9533416e87a390478289e1e7.r2.dev` (médias) et `mozice-media-worker.marketplacezando-zandoafrica23.workers.dev` (API). L’accès `r2.dev` et le Worker sont à activer/déployer.

**Périmètre approuvé : seuls les nouveaux médias passent à R2. Ne pas copier les objets historiques, modifier leurs références Supabase, acheter un domaine ni changer les nameservers.** Les hôtes `r2.dev` et `workers.dev` sont gérés gratuitement par Cloudflare, pas des domaines personnalisés Mozice. `r2.dev` est destiné au développement, limité en débit et son activation rend les objets du bucket lisibles publiquement; l’utilisateur a explicitement approuvé cet accès public pour les médias publiés. Le palier gratuit R2 comprend 10 GB-month, 1 million d’opérations A, 10 millions d’opérations B et l’egress gratuit; tout dépassement peut être facturé. Ne jamais placer une clé `service_role` Supabase ou une clé d’accès R2 dans le frontend, l’APK ou le dépôt.

Le Worker téléverse les petites pièces vers une clé temporaire via le binding R2; les vidéos de plus de 10 MiB utilisent des parties de 8 MiB via le même Worker. Après validation de l’identité, la taille, le type et la signature, il copie l’objet vers une clé publique et supprime le staging. Le binding évite toute clé S3 persistante. La finalisation est idempotente. L’endpoint de suppression R2 répond volontairement `503` tant qu’une coordination atomique entre références et suppression n’est pas implémentée; les objets R2 orphelins restent conservés.

Le correctif d’affichage des vidéos portrait sur desktop est déjà sur `main` (commit `7a0a91d`) et n’est pas remplacé par ce chantier.

## Architecture et paramètres à choisir

- **Domaine public des fichiers** : `https://pub-9216d13c9533416e87a390478289e1e7.r2.dev` (sous-domaine Cloudflare gratuit destiné au développement, limité en débit; objets publics par URL). Le bucket ne contient aucune copie historique; seuls les nouveaux uploads y seront publiés.
- **Domaine de l’API Worker** : `https://mozice-media-worker.marketplacezando-zandoafrica23.workers.dev` (sous-domaine Cloudflare gratuit, non personnalisé). Le Worker sera publié et activé sur cette adresse.
- **Origine navigateur autorisée** : GitHub Pages est servi depuis `https://dalidycompte.github.io` (le chemin `/moziceprojet-ssa/` ne fait pas partie de l’origine); le Worker compare cette valeur exactement.
- **Origine Android/WebView** : l’origine Capacitor attendue est `https://localhost`; elle figure dans `ALLOWED_ORIGINS` et reste à confirmer sur appareil après le prochain build Android.

### Configuration Worker

Variables non secrètes côté Worker :

- `SUPABASE_URL` : URL du projet Mozice.
- `SUPABASE_ANON_KEY` : clé publique anon du projet, utilisée côté Worker pour vérifier l’utilisateur et appliquer les politiques/RLS.
- Le binding `MEDIA_BUCKET` pointe vers `mozice-pro-media`.
- `MEDIA_PUBLIC_BASE_URL=https://pub-9216d13c9533416e87a390478289e1e7.r2.dev` : origine HTTPS publique des médias, sans `/` final.
- `ALLOWED_ORIGINS` : liste séparée par des virgules des origines web et Android autorisées; valeurs exactes, sans wildcard.

Pas de secret R2 requis : le Worker utilise le binding du bucket, et non l’API S3.

Variable de build publique du frontend et de l’application Android :

- `VITE_MEDIA_WORKER_URL` : origine HTTPS de l’API Worker, sans `/` final. Ce n’est pas un secret. Ne jamais y placer une clé R2.

Cloudflare confirme que le bucket `mozice-pro-media` est en région `WEUR` (classe `Standard`). L’hôte `r2.dev` attribué est `pub-9216d13c9533416e87a390478289e1e7.r2.dev` et reste à activer; le sous-domaine du compte Workers est `marketplacezando-zandoafrica23`. Aucun achat de domaine ni nom custom n’est nécessaire pour la solution approuvée; l’accès public à `r2.dev` est un réglage distinct du déploiement Worker.

### CORS Worker et règle CORS R2 existante

La règle live `mozice-web-uploads` de R2 est conservée : origines `https://dalidycompte.github.io` et `https://localhost`, méthode `PUT`, en-têtes S3 et `ETag`. Le nouveau flux n’envoie plus directement depuis le navigateur vers R2; cette règle n’est donc pas sur le chemin actif. Le Worker autorise `POST, OPTIONS`, `Authorization, Content-Type` et compare exactement `ALLOWED_ORIGINS`. L’origine non enregistrée `https://mozice.com` a été retirée. Ne pas utiliser `*` comme origine.

Le CORS Worker et la règle CORS du bucket R2 sont deux configurations distinctes. Le CORS n’est pas un mécanisme d’autorisation des objets; l’accès public de lecture R2 a été approuvé séparément.

## Procédure progressive

### 1. Préparer et valider sans écrire

1. Garder les origines exactes `https://dalidycompte.github.io` et `https://localhost` dans `ALLOWED_ORIGINS`.
2. Activer le sous-domaine public `r2.dev` approuvé et le Worker `workers.dev`; configurer `MEDIA_PUBLIC_BASE_URL` avec l’URL `r2.dev` et lier `MEDIA_BUCKET`.
3. Déployer le Worker et tester le preflight `OPTIONS`, le refus d’une origine non autorisée et le rejet sans jeton Supabase valide.
4. Vérifier que `prepare`, l’upload binaire simple, le multipart, `complete` et `abort` valident la session Supabase et les droits métier pour annonce, plat, conversation, galerie, entreprise, avatar et réglages admin.
5. Vérifier les refus pour extension/MIME incohérents, signature incorrecte, image > 2 MiB, vidéo > 50 MiB, fichier vide, partie multipart surdimensionnée et origine non autorisée.
6. Tester un upload de recette et son URL publique depuis le web puis un appareil Android; confirmer progression, annulation et reprise multipart, puis supprimer l’objet de test après validation.
7. Garder la suppression R2 désactivée (HTTP 503) jusqu’à ce que la coordination atomique avec les références soit implémentée.

### 2. Appliquer le contrôle de référence (DDL)

La migration `supabase/migrations/20261230194603_r2_media_reference_check.sql` a été appliquée au seul projet Mozice et son enregistrement ainsi que la fonction ont été vérifiés. Cette fonction en lecture seule permet de vérifier qu’une URL R2 n’est référencée par aucune colonne métier ni chaîne imbriquée dans `platform_settings.value`; elle limite l’accès aux utilisateurs authentifiés propriétaires ou administrateurs. Le Worker actuel ne l’appelle pas : son endpoint de suppression répond `503` et ne supprime aucun objet tant qu’une coordination atomique n’est pas mise en œuvre. Les politiques RLS n’ont pas été modifiées.

### 3. Audit de l’inventaire Supabase

Exécuter depuis une machine d’administration approuvée, avec dépendances du projet installées. Les variables doivent rester dans l’environnement de processus et ne pas être imprimées :

```sh
export SUPABASE_URL='https://quvckpanhylwkrjilkoi.supabase.co'
export SUPABASE_SERVICE_ROLE_KEY='<secret fourni par le coffre-fort>'
node scripts/migrate-supabase-media-to-r2.mjs --audit
```

Le mode `--audit` inventorie récursivement les buckets publics `images` et `videos`, donne les comptes et tailles connues et ne modifie aucune donnée. Un contrôle SQL live a confirmé `images` : 31 objets / 24 379 342 octets; `videos` : 3 objets / 64 633 372 octets. L’audit des références compte encore 12 lignes dans `listing_images.url`, 3 logos, 3 bannières, 2 vidéos de listings, 2 vidéos et 2 miniatures dans `videos`, ainsi que 4 URLs imbriquées dans `platform_settings.value`. Aucune de ces références n’a été changée.

### 4. Copier et vérifier chaque objet dans R2

Configurer également, dans le même environnement serveur protégé, `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME=mozice-pro-media` et `MEDIA_PUBLIC_BASE_URL=https://<domaine-media>`. La clé R2 doit avoir accès au seul bucket cible. Choisir un chemin de manifeste privé et durable, sauvegardé hors dépôt; par défaut, le script utilise `/tmp/mozice-r2-media-manifest.json`.

```sh
export MEDIA_MIGRATION_MANIFEST='/chemin/privé/mozice-r2-media-manifest.json'
node scripts/migrate-supabase-media-to-r2.mjs --copy
```

Le script recense de nouveau la source, vérifie signature, extension, MIME et limites, copie les objets, calcule leur SHA-256, relit chaque objet depuis R2 et compare contenu, taille, empreinte et type. Il ré-inventorie la source à la fin et refuse de produire un manifeste valide si l’inventaire a changé en cours de copie. Conserver le manifeste, le protéger (mode fichier privé) et archiver son empreinte. Aucune copie source n’est supprimée.

Si un objet viole une limite ou une validation, arrêter et résoudre l’exception explicitement; ne pas contourner le contrôle ni appliquer les références.

### 5. Pilote puis mise à jour des références

Après validation du domaine CDN depuis le web et Android, réaliser un pilote contrôlé. Vérifier l’ouverture de toutes les URL R2, les formats portrait et paysage, les miniatures, l’accès historique aux URL Supabase, et les parcours métiers. Conserver les anciens buckets et objets accessibles.

Quand l’inventaire est stable et tous les objets du manifeste relus/vérifiés, suspendre réellement toutes les écritures de références médias pendant l’opération, puis exécuter en maintenance contrôlée. Le script refuse `--apply-refs` sans l’attestation d’environnement `MEDIA_MIGRATION_WRITES_PAUSED=YES`; cette valeur ne remplace pas la suspension des écritures.

```sh
export MEDIA_MIGRATION_WRITES_PAUSED='YES'
node scripts/migrate-supabase-media-to-r2.mjs --apply-refs
```

Avant toute mise à jour, le script vérifie le projet source autorisé, le bucket cible, la version et la cible du manifeste, recontrôle l’inventaire Supabase, puis relit et vérifie le contenu de **chaque** objet R2. Il ne remplace que les références source correspondantes dans les colonnes listées et les chaînes imbriquées dans `platform_settings.value`, conserve les paramètres query/fragment des URLs et vérifie qu’une mise à jour de ligne a effectivement eu lieu. Il affiche le nombre de références restantes et échoue si des URLs Supabase publiques sont encore trouvées dans les emplacements inspectés. Examiner le compte-rendu et faire un audit applicatif en lecture avant de déclarer la migration achevée.

Les buckets source Supabase restent en place après `--apply-refs`. Aucun mode de suppression de source n’est prévu ou autorisé dans cette procédure.

## Recette post-bascule

- Ouvrir des médias historiques par leur nouvelle URL CDN dans une session anonyme et confirmer leur affichage, taille et type.
- Tester upload direct d’une petite image, upload multipart d’une vidéo > 10 MiB, progression, reprise et annulation sur web puis Android.
- Tester la lecture des vidéos verticales sur mobile et desktop, les miniatures, et les remplacements.
- Confirmer les contrôles d’autorisation sur les propriétaires, non-propriétaires et administrateurs pour chaque contexte.
- Rechercher les références `supabase.co/storage/v1/object/public/images` et `/videos` dans les colonnes et paramètres recensés; analyser tout résultat restant.
- Contrôler les erreurs du Worker, les logs R2 et les métriques d’échec CORS/ETag. Ne journaliser ni jetons ni URLs présignées.
- Maintenir les objets historiques Supabase jusqu’à une période d’observation et une validation métier documentée.

## Retour arrière

Aucun rollback automatique des références n’est implémenté dans le script actuel. En cas d’incident après `--apply-refs` :

1. Suspendre les changements médias et ne supprimer aucun objet Supabase ou R2.
2. Désactiver temporairement les nouveaux uploads R2 côté déploiement applicatif si nécessaire, sans retirer les domaines CDN ni les objets.
3. Restaurer les colonnes et valeurs `platform_settings.value` depuis une sauvegarde Supabase point-in-time validée **ou** exécuter une procédure inverse spécifiquement revue à partir du manifeste, qui ne remplace que les URL R2 issues de cette migration par leur `sourceUrl`; préserver toute référence modifiée depuis.
4. Vérifier l’accès aux URL Supabase historiques, puis rétablir la version applicative compatible. Garder les objets R2 copiés pendant l’analyse.

Tester et documenter le rollback inverse sur la recette avant d’exécuter la bascule production. Ne jamais effectuer de restauration globale non examinée, ni supprimer les objets R2 pour tenter de réparer les références.

## Limites connues et statut des vérifications

Les tests Vitest ciblés couvrent six validations pures (UUID, finalité/MIME-extension, signature, clés/URL canoniques, parties/ETags multipart et CORS exact). `pnpm build`, `pnpm exec tsc --noEmit` et `git diff --check` passent dans l’état actuel. Ces contrôles ne remplacent pas un test Worker/R2/Supabase de bout en bout.

Le lint global du dépôt reste signalé comme non fiable/incomplet par l’environnement (outils `tsgo`/`ast-grep`, permissions de scripts `.rules` et répertoire `.dist`); Biome a été exécuté en correction ciblée sur les fichiers du chantier.

**État au 30 décembre 2026 :** le contrôle SQL de références est appliqué et l’audit de l’inventaire a été relu par SQL sans modification. Le site actuellement publié est `https://dalidycompte.github.io/moziceprojet-ssa/`, origine `https://dalidycompte.github.io`; l’origine Android Capacitor attendue par défaut est `https://localhost`, à confirmer sur appareil de recette. Le CORS live de R2 autorise exactement ces deux origines, avec `PUT`, les en-têtes nécessaires et `ETag` exposé. `mozice.com` n’est pas enregistré selon les vérifications RDAP (`404`) et DNS (`NXDOMAIN`); sa zone Cloudflare est `pending`, sans enregistrements DNS ni changement de nameservers. Aucun domaine personnalisé R2 ni Worker Mozice n’est configuré. La copie R2, la mise à jour des références et le déploiement du Worker ne sont pas exécutés. La production reste bloquée par l’établissement d’un domaine enregistré, l’activation/vérification de sa zone et de ses DNS, la confirmation de l’origine Android en recette, la configuration CORS du Worker (`ALLOWED_ORIGINS`) et l’absence des clés R2, de `SUPABASE_SERVICE_ROLE_KEY` et de `MEDIA_PUBLIC_BASE_URL` dans l’environnement sécurisé. Ne pas changer les nameservers ni utiliser un domaine candidat sans validation.
