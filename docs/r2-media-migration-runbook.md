# Mozice Pro — runbook de migration des médias vers Cloudflare R2

## État et garde-fous

**Important : les étapes historiques d’audit détaillé, de copie vers R2 et de mise à jour des références Supabase ci-dessous sont hors périmètre et ne doivent pas être exécutées pour cette mise en production.** Seuls les nouveaux médias publiés utilisent R2; les images/vidéos existantes et leurs références restent sur Supabase. Le SQL de contrôle déjà appliqué n’a pas copié ni modifié de média.

La migration SQL de contrôle des références a été appliquée au projet Supabase `quvckpanhylwkrjilkoi` sous la version `20261230194603`. Aucun objet historique n’a été copié et aucune référence Supabase n’a été modifiée; les médias existants restent sur Supabase. La PR #1 a été fusionnée dans `main` au commit `cb5089de72f815c9c3408fa56b989f9d685ac758`. Le Worker et l’accès public R2 sont activés; les workflows Pages et Android associés à cette fusion ont réussi. L’upload authentifié de bout en bout reste à valider avec une session utilisateur Mozice.

**Périmètre approuvé : seuls les nouveaux médias passent à R2. Ne pas copier les objets historiques, modifier leurs références Supabase, acheter un domaine ni changer les nameservers.** Les hôtes `r2.dev` et `workers.dev` sont gérés gratuitement par Cloudflare, pas des domaines personnalisés Mozice. `r2.dev` est destiné au développement, limité en débit et son activation rend les objets du bucket lisibles publiquement; l’utilisateur a explicitement approuvé cet accès public pour les médias publiés. Le palier gratuit R2 comprend 10 GB-month, 1 million d’opérations A, 10 millions d’opérations B et l’egress gratuit; tout dépassement peut être facturé. Ne jamais placer une clé `service_role` Supabase ou une clé d’accès R2 dans le frontend, l’APK ou le dépôt.

Le Worker téléverse les petites pièces vers une clé temporaire via le binding R2; les vidéos de plus de 10 MiB utilisent des parties de 8 MiB via le même Worker. Après validation de l’identité, la taille, le type et la signature, il copie l’objet vers une clé publique et supprime le staging. Le binding évite toute clé S3 persistante. La finalisation est idempotente. L’endpoint de suppression R2 répond volontairement `503` tant qu’une coordination atomique entre références et suppression n’est pas implémentée; les objets R2 orphelins restent conservés.

Le correctif d’affichage des vidéos portrait sur desktop est déjà sur `main` (commit `7a0a91d`) et n’est pas remplacé par ce chantier.

## Architecture et paramètres en production

- **Domaine public des fichiers** : `https://pub-9216d13c9533416e87a390478289e1e7.r2.dev` (sous-domaine Cloudflare gratuit destiné au développement, limité en débit; objets publics par URL). Le bucket ne contient aucune copie historique; seuls les nouveaux uploads y seront publiés.
- **Domaine de l’API Worker** : `https://mozice-media-worker.marketplacezando-zandoafrica23.workers.dev` (sous-domaine Cloudflare gratuit, non personnalisé). Le Worker `mozice-media-worker` y est publié; la version `90835f2b-f652-4bde-b3f2-6fa39ff02a32` sert 100 % du trafic.
- **Origine navigateur autorisée** : GitHub Pages est servi depuis `https://dalidycompte.github.io` (le chemin `/moziceprojet-ssa/` ne fait pas partie de l’origine); le Worker compare cette valeur exactement.
- **Origine Android/WebView** : l’origine Capacitor attendue est `https://localhost`; elle figure dans `ALLOWED_ORIGINS` et son preflight Worker répond `204`. Le build Android 1.8.1 est publié, mais le test d’upload réel sur appareil n’a pas été réalisé.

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

Cloudflare confirme que le bucket `mozice-pro-media` est en région `WEUR` (classe `Standard`). L’accès public `r2.dev` est activé à `pub-9216d13c9533416e87a390478289e1e7.r2.dev`; l’inventaire relevé juste avant l’activation comptait 0 objet. Aucun achat de domaine ni nom custom n’est nécessaire pour la solution approuvée; l’accès public à `r2.dev` est un réglage distinct du déploiement Worker.

### CORS Worker et règle CORS R2 existante

La règle live `mozice-web-uploads` de R2 est conservée : origines `https://dalidycompte.github.io` et `https://localhost`, méthode `PUT`, en-têtes S3 et `ETag`. Le nouveau flux n’envoie plus directement depuis le navigateur vers R2; cette règle n’est donc pas sur le chemin actif. Le Worker autorise `POST, OPTIONS`, `Authorization, Content-Type` et compare exactement `ALLOWED_ORIGINS`. L’origine non enregistrée `https://mozice.com` a été retirée. Ne pas utiliser `*` comme origine.

Le CORS Worker et la règle CORS du bucket R2 sont deux configurations distinctes. Le CORS n’est pas un mécanisme d’autorisation des objets; l’accès public de lecture R2 a été approuvé séparément.

## État de déploiement et recette

### Configuration live vérifiée

1. `ALLOWED_ORIGINS` est limité à `https://dalidycompte.github.io` et `https://localhost`; aucun wildcard n’est utilisé.
2. Le bucket `mozice-pro-media` est lié au Worker par `MEDIA_BUCKET`; l’URL de lecture publique `r2.dev` est activée et `MEDIA_PUBLIC_BASE_URL` pointe vers elle.
3. Le Worker est actif sur `workers.dev`. Les tests live ont réussi : preflight navigateur `204`, preflight `https://localhost` `204`, origine non autorisée `403`, et préparation d’upload sans jeton `401`.
4. Le build Pages et la release Android 1.8.1 ont réussi. L’URL du Worker est présente dans les bundles JS réellement servis par GitHub Pages.
5. La suppression R2 reste désactivée (HTTP `503`) jusqu’à ce qu’une coordination atomique avec les références soit implémentée.

### Vérifications encore requises

L’upload authentifié de bout en bout (image et vidéo multipart) et son essai sur un appareil Android n’ont pas été réalisés : aucune session/jeton utilisateur Mozice n’était disponible. Les workflows réussis prouvent la compilation et la publication, pas le parcours métier complet. Effectuer ces essais avec un compte de recette autorisé avant de considérer le flux d’upload totalement validé. Ne pas exécuter la migration historique ni créer de références de test dans les comptes réels.

### Contrôle de référence (DDL) — déjà appliqué

La migration `supabase/migrations/20261230194603_r2_media_reference_check.sql` a été appliquée au seul projet Mozice et son enregistrement ainsi que la fonction ont été vérifiés. Cette fonction en lecture seule permet de vérifier qu’une URL R2 n’est référencée par aucune colonne métier ni chaîne imbriquée dans `platform_settings.value`; elle limite l’accès aux utilisateurs authentifiés propriétaires ou administrateurs. Le Worker actuel ne l’appelle pas : son endpoint de suppression répond `503` et ne supprime aucun objet tant qu’une coordination atomique n’est pas mise en œuvre. Les politiques RLS n’ont pas été modifiées.

**La suite décrit une migration de médias historiques, hors périmètre de cette mise en production : ne pas exécuter ces étapes.**

### 1. Audit de l’inventaire Supabase (migration historique — ne pas exécuter)

Exécuter depuis une machine d’administration approuvée, avec dépendances du projet installées. Les variables doivent rester dans l’environnement de processus et ne pas être imprimées :

```sh
export SUPABASE_URL='https://quvckpanhylwkrjilkoi.supabase.co'
export SUPABASE_SERVICE_ROLE_KEY='<secret fourni par le coffre-fort>'
node scripts/migrate-supabase-media-to-r2.mjs --audit
```

Le mode `--audit` inventorie récursivement les buckets publics `images` et `videos`, donne les comptes et tailles connues et ne modifie aucune donnée. Un contrôle SQL live a confirmé `images` : 31 objets / 24 379 342 octets; `videos` : 3 objets / 64 633 372 octets. L’audit des références compte encore 12 lignes dans `listing_images.url`, 3 logos, 3 bannières, 2 vidéos de listings, 2 vidéos et 2 miniatures dans `videos`, ainsi que 4 URLs imbriquées dans `platform_settings.value`. Aucune de ces références n’a été changée.

### 2. Copier et vérifier chaque objet dans R2 (migration historique — ne pas exécuter)

Configurer également, dans le même environnement serveur protégé, `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME=mozice-pro-media` et `MEDIA_PUBLIC_BASE_URL=https://<domaine-media>`. La clé R2 doit avoir accès au seul bucket cible. Choisir un chemin de manifeste privé et durable, sauvegardé hors dépôt; par défaut, le script utilise `/tmp/mozice-r2-media-manifest.json`.

```sh
export MEDIA_MIGRATION_MANIFEST='/chemin/privé/mozice-r2-media-manifest.json'
node scripts/migrate-supabase-media-to-r2.mjs --copy
```

Le script recense de nouveau la source, vérifie signature, extension, MIME et limites, copie les objets, calcule leur SHA-256, relit chaque objet depuis R2 et compare contenu, taille, empreinte et type. Il ré-inventorie la source à la fin et refuse de produire un manifeste valide si l’inventaire a changé en cours de copie. Conserver le manifeste, le protéger (mode fichier privé) et archiver son empreinte. Aucune copie source n’est supprimée.

Si un objet viole une limite ou une validation, arrêter et résoudre l’exception explicitement; ne pas contourner le contrôle ni appliquer les références.

### 3. Pilote puis mise à jour des références (migration historique — ne pas exécuter)

Après validation du domaine CDN depuis le web et Android, réaliser un pilote contrôlé. Vérifier l’ouverture de toutes les URL R2, les formats portrait et paysage, les miniatures, l’accès historique aux URL Supabase, et les parcours métiers. Conserver les anciens buckets et objets accessibles.

Quand l’inventaire est stable et tous les objets du manifeste relus/vérifiés, suspendre réellement toutes les écritures de références médias pendant l’opération, puis exécuter en maintenance contrôlée. Le script refuse `--apply-refs` sans l’attestation d’environnement `MEDIA_MIGRATION_WRITES_PAUSED=YES`; cette valeur ne remplace pas la suspension des écritures.

```sh
export MEDIA_MIGRATION_WRITES_PAUSED='YES'
node scripts/migrate-supabase-media-to-r2.mjs --apply-refs
```

Avant toute mise à jour, le script vérifie le projet source autorisé, le bucket cible, la version et la cible du manifeste, recontrôle l’inventaire Supabase, puis relit et vérifie le contenu de **chaque** objet R2. Il ne remplace que les références source correspondantes dans les colonnes listées et les chaînes imbriquées dans `platform_settings.value`, conserve les paramètres query/fragment des URLs et vérifie qu’une mise à jour de ligne a effectivement eu lieu. Il affiche le nombre de références restantes et échoue si des URLs Supabase publiques sont encore trouvées dans les emplacements inspectés. Examiner le compte-rendu et faire un audit applicatif en lecture avant de déclarer la migration achevée.

Les buckets source Supabase restent en place après `--apply-refs`. Aucun mode de suppression de source n’est prévu ou autorisé dans cette procédure.

## Recette post-bascule

- Avec un compte de recette autorisé, tester le flux `prepare` → upload binaire → `complete` pour une image, puis le flux multipart d’une vidéo > 10 MiB.
- Vérifier l’ouverture de l’URL publique R2, la progression, l’annulation et la reprise; répéter sur web et appareil Android (`https://localhost`).
- Contrôler les autorisations métier et les erreurs du Worker sans journaliser de jetons ni d’URLs sensibles.
- Vérifier que les références Supabase historiques sont inchangées; les objets historiques doivent rester lisibles à leur URL d’origine.
- Ne pas lancer le script de migration historique. Le endpoint de suppression R2 restant désactivé, prévoir la gestion sûre des seuls objets de recette avant de les créer.

## Retour arrière

La procédure de rollback par manifeste ci-dessous ne concerne qu’une éventuelle migration historique future et **ne doit pas être exécutée dans cette mise en production**, où aucune référence Supabase n’a été déplacée.

En cas d’incident sur les nouveaux uploads : suspendre temporairement la création de nouveaux médias R2 en revenant à une version applicative compatible, sans désactiver la lecture publique et sans supprimer les objets R2 ni les sources Supabase. Garder l’endpoint de suppression désactivé (`503`); rétablir ensuite la version applicative après correction. Les médias historiques continuent d’utiliser leurs références Supabase d’origine.

Ne jamais effectuer de restauration globale non examinée ni supprimer des objets R2 pour tenter de réparer des références.

## Limites connues et statut des vérifications

Les tests Vitest ciblés couvrent six validations pures (UUID, finalité/MIME-extension, signature, clés/URL canoniques, parties/ETags multipart et CORS exact). `pnpm build`, `pnpm exec tsc --noEmit` et `git diff --check` passent dans l’état actuel. Ces contrôles ne remplacent pas un test Worker/R2/Supabase de bout en bout.

Le lint global du dépôt reste signalé comme non fiable/incomplet par l’environnement (outils `tsgo`/`ast-grep`, permissions de scripts `.rules` et répertoire `.dist`); Biome a été exécuté en correction ciblée sur les fichiers du chantier.

**État vérifié au 31 décembre 2026 :** la PR #1 est fusionnée dans `main` au commit `cb5089de72f815c9c3408fa56b989f9d685ac758`; le commit courant de `main` est `63b887c` (publication Android 1.8.1). Le Worker `mozice-media-worker` est déployé sur `workers.dev`, version `90835f2b-f652-4bde-b3f2-6fa39ff02a32`, à 100 % du trafic. L’accès public de `r2.dev` est activé; 0 objet était présent juste avant l’activation. Le workflow Pages (run `52855054335`) et le workflow Android (run `52855054206`) ont réussi; le site live sert bien le Worker et la release Android 1.8.1 a été publiée. Les tests live CORS/authentification préliminaire passent (`204`, `204`, `403`, `401`). L’upload authentifié de bout en bout et l’essai sur appareil Android restent à réaliser, faute de session utilisateur Mozice. Aucun objet historique n’a été copié et aucune référence Supabase n’a été modifiée. `mozice.com` n’a pas été acheté, aucun nameserver n’a été changé. `r2.dev` reste limité en débit et destiné au développement selon Cloudflare; le palier gratuit a des quotas et les dépassements peuvent être facturés.
