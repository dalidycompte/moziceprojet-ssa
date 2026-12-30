# Mozice Pro — runbook de migration des médias vers Cloudflare R2

## État et garde-fous

La migration SQL de contrôle des références a été appliquée au projet Supabase `quvckpanhylwkrjilkoi` sous la version `20261230194603`. Aucun objet n’a été copié et aucune référence Supabase n’a été modifiée. Le bucket `mozice-pro-media` existe. La zone Cloudflare `mozice.com` a été créée le 30 décembre 2026 en état `pending`, sans enregistrement DNS; les nameservers du registrar n’ont pas été modifiés. Les vérifications publiques Verisign RDAP (`404`) et DNS (`NXDOMAIN`) indiquent que le domaine doit être confirmé ou corrigé avant toute mise en service. Aucun Worker média ni domaine personnalisé R2 n’est configuré; les anciens objets Supabase restent en place.

**Ne pas lancer la copie, l’application des références ou un déploiement de production avant d’avoir confirmé un domaine enregistré, activé la zone et vérifié ses enregistrements DNS, configuré CORS et rangé les secrets dans le gestionnaire de secrets du serveur.** Les clés d’accès R2 et la clé `service_role` Supabase ne doivent jamais être intégrées au frontend, à l’application Android, au dépôt ou à un fichier `.env` commité.

Le Worker envoie d’abord les objets vers un préfixe temporaire `upload/`; après validation, il les recopie sous une clé publique distincte et supprime l’objet temporaire. Un lien PUT expirant peut ainsi seulement réécrire la clé temporaire, pas un objet déjà publié. La finalisation est idempotente. L’endpoint de suppression R2 répond volontairement `503` tant qu’une coordination atomique entre références et suppression n’est pas implémentée; les objets R2 orphelins restent conservés.

Le correctif d’affichage des vidéos portrait sur desktop est déjà sur `main` (commit `7a0a91d`) et n’est pas remplacé par ce chantier.

## Architecture et paramètres à choisir

- **Domaine public des fichiers** : le site web actuellement publié est `https://dalidycompte.github.io/moziceprojet-ssa/`, servi depuis l’origine `https://dalidycompte.github.io`. Ce domaine GitHub Pages n’est pas un domaine personnalisé contrôlable pour créer un hôte CDN `media.*`. Le dépôt référence `https://mozice.com` dans `public/sitemap.xml`, mais Verisign RDAP répond `404` et le DNS `NXDOMAIN`; aucun domaine de marque enregistré n’a été confirmé. `https://media.mozice.com` reste donc un candidat non utilisable jusqu’à l’établissement d’un domaine enregistré et à la vérification de sa zone Cloudflare. `r2.dev` reste désactivé. Les médias servis par le domaine choisi seront publiquement lisibles; la préparation, l’envoi et la finalisation sont protégés par le Worker; la suppression R2 reste désactivée jusqu’à une coordination atomique des références. Les photos de messages resteront donc lisibles par URL comme les anciens objets Supabase publics. Si les pièces jointes de conversation doivent être privées, définir une lecture authentifiée/signée avant la mise en production.
- **Domaine de l’API Worker** : `https://media-api.mozice.com` est un candidat non configuré et dépend du même domaine enregistré et de la zone active/vérifiée. Le Worker doit être exposé par un domaine personnalisé ou une route Cloudflare contrôlée; ne pas utiliser `workers.dev` en production.
- **Origine navigateur autorisée** : l’origine du site GitHub Pages actuellement publié est `https://dalidycompte.github.io` (l’URL du site comprend le chemin `/moziceprojet-ssa/`, qui ne fait pas partie de l’origine). Le Worker compare les origines exactement. Remplacer cette valeur lors de la migration vers un domaine web contrôlé.
- **Origine Android/WebView** : la configuration Capacitor 7 du dépôt n’a pas de `server.url` ni de surcharge d’hôte/schéma; l’origine native attendue par défaut est `https://localhost`. La vérifier sur un build Android de recette avant production.

### Configuration Worker

Variables non secrètes côté Worker :

- `SUPABASE_URL` : URL du projet Mozice.
- `SUPABASE_ANON_KEY` : clé publique anon du projet, utilisée côté Worker pour vérifier l’utilisateur et appliquer les politiques/RLS.
- `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte Cloudflare.
- `R2_BUCKET_NAME=mozice-pro-media`.
- `MEDIA_PUBLIC_BASE_URL` : origine HTTPS du domaine public des médias, sans `/` final.
- `ALLOWED_ORIGINS` : liste séparée par des virgules des origines web et Android autorisées; valeurs exactes, sans wildcard.

Secrets Worker, configurés par `wrangler secret put` ou le tableau de bord :

- `R2_ACCESS_KEY_ID` et `R2_SECRET_ACCESS_KEY` : paire dédiée à R2, limitée au bucket cible et aux opérations nécessaires au Worker.

Variable de build publique du frontend et de l’application Android :

- `VITE_MEDIA_WORKER_URL` : origine HTTPS de l’API Worker, sans `/` final. Ce n’est pas un secret. Ne jamais y placer une clé R2.

L’inspection Cloudflare du 30 décembre 2026 confirme que le bucket `mozice-pro-media` est en région `WEUR` (classe `Standard`). La zone `mozice.com` a été ajoutée au compte en état `pending`, mais sa liste d’enregistrements DNS est vide; aucun changement de nameservers n’a été effectué. Les contrôles publics Verisign RDAP (`404`) et DNS (`NXDOMAIN`) imposent d’établir un domaine enregistré et de vérifier la zone avant activation. Aucun domaine personnalisé R2 ni Worker Mozice n’est configuré; `r2.dev` est désactivé. Le fichier local Wrangler déclare le binding du bucket, mais les variables et secrets de production restent à configurer.

### CORS R2 indispensable au PUT direct et au multipart

Après vérification des origines du site et de Capacitor, la règle live `mozice-web-uploads` du bucket `mozice-pro-media` a été mise à jour puis relue le 30 décembre 2026. Elle autorise exactement `https://dalidycompte.github.io` et `https://localhost`, avec `PUT`, les en-têtes nécessaires aux URL présignées (`Content-Type`, `Cache-Control`, `x-amz-meta-expected-size`, `x-amz-meta-owner-id`, `x-amz-meta-uploaded-by` et `x-amz-meta-purpose`), `ETag` exposé et `MaxAgeSeconds=3600`. L’ancienne origine `https://mozice.com` a été retirée, le domaine n’étant pas enregistré selon les contrôles disponibles. Confirmer l’origine Android sur un build de recette et synchroniser ces origines validées dans le futur `ALLOWED_ORIGINS` du Worker avant tout déploiement. Ne pas utiliser `*` comme origine.

Le CORS du Worker (`ALLOWED_ORIGINS`) et le CORS du bucket R2 sont deux configurations distinctes : les deux doivent autoriser les mêmes origines nécessaires. La lecture publique via le domaine CDN est un choix d’accès séparé; le CORS n’est pas un mécanisme d’autorisation des objets.

## Procédure progressive

### 1. Préparer et valider sans écrire

1. Établir un domaine enregistré contrôlable pour les médias et l’API, activer/vérifier la zone, ses enregistrements DNS et certificats TLS; confirmer l’origine web qui sera réellement servie et vérifier l’origine Android sur un build de recette.
2. Configurer le domaine personnalisé R2, puis vérifier la règle CORS live décrite ci-dessus et ajuster les origines exactes au domaine choisi. Vérifier que `r2.dev` est toujours désactivé.
3. Configurer les variables et secrets du Worker dans l’environnement sécurisé, puis déployer le Worker sur un environnement de recette d’abord. Définir le domaine Worker et `VITE_MEDIA_WORKER_URL` dans le build de recette.
4. Depuis navigateur et Android, vérifier le preflight `OPTIONS` du Worker, le refus d’une origine non autorisée, le preflight R2 et la visibilité de l’en-tête `ETag` sur un PUT multipart de test.
5. Vérifier que le Worker valide la session Supabase et l’accès au contexte métier avant de produire une URL présignée : annonce, plat rattaché à son annonce, conversation, galerie, logo/bannière d’entreprise, avatar et réglages admin. Tester qu’un autre compte ne peut ni préparer ni finaliser un upload pour ces ressources.
6. Vérifier les cas de refus : extension/MIME incohérents, signature incorrecte, image > 2 MiB, vidéo > 50 MiB, fichier vide, URL non canonique, URL présignée expirée et origine non autorisée.
7. Après finalisation d’un upload de test, rejouer le lien PUT temporaire puis rappeler `complete`; vérifier que l’URL publiée continue de servir le contenu validé original. Confirmer qu’un appel d’administration ne supprime jamais l’objet temporaire d’un autre uploader en cas de métadonnées incompatibles.
8. Tester la progression, l’annulation avec `AbortSignal`, l’abandon multipart côté Worker, la reprise après rechargement de la page et les ETags. Le seuil multipart est supérieur à 10 MiB; les parties font 8 MiB, au maximum 7.
9. Tester la suppression de référence : l’endpoint de suppression R2 doit répondre `503` sans effacer l’objet, jusqu’à l’existence d’une coordination atomique vérifiée.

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
