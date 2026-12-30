# État de reprise — nouveaux médias Mozice vers Cloudflare R2

Dernière vérification : 31 décembre 2026. PR #1 fusionnée dans `main` au commit `cb5089de72f815c9c3408fa56b989f9d685ac758`. `main` a ensuite reçu le commit `63b887c` pour publier Android 1.8.1. La branche documentaire de suivi part de ce dernier commit.

## Périmètre et décisions

Seuls les nouveaux médias publiés par Mozice passent par Cloudflare R2. Les médias historiques, leurs références Supabase et les buckets source restent inchangés : aucun objet historique n’a été copié, aucune référence n’a été modifiée et aucun bucket n’a été supprimé. Le script `scripts/migrate-supabase-media-to-r2.mjs` ne doit pas être exécuté pour cette tâche.

L’utilisateur a refusé l’achat de `mozice.com` et a expressément autorisé la configuration gratuite de production avec lecture publique des objets R2. Aucun achat de domaine ni changement de nameservers n’a été effectué.

- Lecture des nouveaux médias : `https://pub-9216d13c9533416e87a390478289e1e7.r2.dev`
- Uploads authentifiés via Worker : `https://mozice-media-worker.marketplacezando-zandoafrica23.workers.dev`
- Bucket : `mozice-pro-media` (région `WEUR`)

Ce sont des sous-domaines Cloudflare, pas des domaines personnalisés Mozice. `r2.dev` est limité en débit et Cloudflare le destine au développement; le palier gratuit R2 comprend des quotas qui peuvent être dépassés et facturés. Toute lecture par URL est publique. L’inventaire Cloudflare comptait 0 objet juste avant l’activation de l’accès public.

## État production

Le Worker `mozice-media-worker` est déployé et activé sur `workers.dev`, version `90835f2b-f652-4bde-b3f2-6fa39ff02a32`, qui sert 100 % du trafic. Il utilise le binding R2 `MEDIA_BUCKET` sans clé S3 persistante. Le endpoint de suppression reste volontairement désactivé (HTTP `503`). Les origines autorisées sont exactement `https://dalidycompte.github.io` et `https://localhost`.

Le workflow GitHub Pages **52855054335** a réussi. Le site live est [moziceprojet-ssa GitHub Pages](https://dalidycompte.github.io/moziceprojet-ssa/); son bundle JavaScript contient l’URL du Worker.

Le workflow Android **52855054206** a réussi : APK et AAB de release construits et signés, release GitHub Android **1.8.1** publiée. Le workflow a ensuite poussé le commit d’incrément de version `63b887c`. Le build publié n’a pas encore été testé sur un appareil réel.

## Code et validations

Le client frontend envoie le binaire au Worker; les petits médias passent en une requête et les vidéos multipart utilisent des parties de 8 MiB. Le Worker valide le jeton Supabase, les autorisations métier, les limites, le type et la signature avant publication.

Validations locales réussies avant fusion : six tests média, TypeScript frontend et Worker, `pnpm build`, dry-run Wrangler (24,03 KiB; gzip 5,85 KiB) et `git diff --check`. Avertissements Vite habituels sur `__dirname` et la taille de chunks; le lint global reste signalé comme incomplet/non fiable par l’environnement.

Tests live Worker réussis : preflight navigateur `204`, preflight `https://localhost` `204`, origine non autorisée `403`, requête de préparation sans jeton `401`.

## Validation utilisateur encore nécessaire

L’upload authentifié complet n’a pas été exercé : aucune session/jeton utilisateur Mozice n’était disponible. Le test sur téléphone Android n’a pas non plus été réalisé. Les déploiements CI et les preflights ne prouvent donc pas encore le parcours complet d’une image ou d’une vidéo.

Avec un compte de recette autorisé, vérifier une image et une vidéo multipart de plus de 10 MiB depuis le web puis Android, la lecture publique de leur URL, les permissions et les erreurs. Le endpoint de suppression renvoyant `503`, prévoir une méthode sûre de nettoyage des seuls objets de recette avant de les créer. Ne pas lancer de migration historique ni toucher aux références Supabase.
