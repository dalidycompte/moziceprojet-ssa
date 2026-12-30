# État de reprise — nouveaux médias Mozice vers Cloudflare R2

Dernière vérification : 30 décembre 2026. Branche : `feature/cloudflare-r2-media`. Pull request #1 : https://github.com/dalidycompte/moziceprojet-ssa/pull/1 (ouverte, sans checks enregistrés à ce stade).

## Périmètre approuvé

Seuls les nouveaux médias publiés par Mozice doivent être envoyés vers Cloudflare R2. Les images et vidéos historiques ainsi que leurs références restent sur Supabase; aucun objet historique n’a été copié, aucune référence n’a été modifiée et aucun bucket Supabase n’a été supprimé. L’utilisateur a refusé l’achat de `mozice.com` et a approuvé les hôtes gratuits Cloudflare en production, avec lecture publique des médias R2.

La solution utilise `https://pub-9216d13c9533416e87a390478289e1e7.r2.dev` pour la lecture des nouveaux objets et `https://mozice-media-worker.marketplacezando-zandoafrica23.workers.dev` pour les uploads authentifiés. Ce sont des sous-domaines Cloudflare, pas des domaines personnalisés Mozice. Aucun achat de domaine ni changement de nameservers n’est requis ou autorisé.

## Code et validations

Le Worker (`workers/media/index.ts`) utilise le binding `MEDIA_BUCKET`, sans clé S3 persistante. Le navigateur/l’application envoie les objets binaires au Worker; les petits fichiers passent en une requête et les vidéos multipart utilisent des parties de 8 MiB. Le Worker vérifie le jeton Supabase, l’autorisation métier, la taille, le MIME et la signature avant de publier l’objet. La suppression R2 reste désactivée (HTTP 503) en attendant une coordination atomique avec les références.

Le client frontend et les workflows GitHub Pages/Android injectent `VITE_MEDIA_WORKER_URL` avec l’adresse Workers gratuite. Le CORS du Worker autorise exactement `https://dalidycompte.github.io` et `https://localhost`; l’origine Android doit être confirmée sur un appareil. La règle CORS R2 existante pour PUT direct est conservée, mais n’est plus sur le chemin actif.

Validations réussies sur la branche locale : `pnpm test:media` (6 tests), `pnpm exec tsc --noEmit`, `pnpm build`, compilation TypeScript ciblée du Worker et `wrangler deploy --dry-run` (24,03 KiB, gzip 5,85 KiB), ainsi que `git diff --check`. Vite conserve ses avertissements habituels sur `__dirname` et les gros chunks. Ces contrôles ne remplacent pas un essai d’upload de bout en bout.

## État live Cloudflare — avant bascule

Le bucket `mozice-pro-media` existe (région `WEUR`). Son domaine `r2.dev` attribué est `pub-9216d13c9533416e87a390478289e1e7.r2.dev`, mais l’accès public est encore désactivé. Le sous-domaine du compte Workers est déjà `marketplacezando-zandoafrica23`; le script `mozice-media-worker` n’existe pas encore. Le code est prêt à être publié, mais ni le Worker ni les nouveaux builds de production ne sont encore en service.

Les hôtes gratuits sont soumis aux limites de service : `r2.dev` est limité en débit et Cloudflare le décrit comme destiné au développement; le palier gratuit R2 comporte des quotas mensuels et des dépassements peuvent être facturés. Quand l’accès est activé, tout objet de ce bucket est publiquement lisible par son URL. L’utilisateur a explicitement accepté ce compromis pour les nouveaux médias.

## Données existantes et Supabase

Le contrôle Supabase précédent recensait 31 objets dans `images` et 3 objets dans `videos`. Les médias publiés et leurs références restent à leur emplacement d’origine. La migration SQL de contrôle de référence `20261230194603_r2_media_reference_check` est appliquée, mais elle n’a pas migré de données et le Worker ne l’utilise pas pour la suppression. Le script `scripts/migrate-supabase-media-to-r2.mjs` ne doit pas être exécuté dans cette tâche.

## Étapes restant à effectuer

1. Committer et pousser les changements locaux sur la branche de la PR, puis vérifier les checks et fusionner le changement approuvé.
2. Publier le Worker `mozice-media-worker` avec son binding R2 et ses variables publiques; activer son URL `workers.dev`.
3. Activer l’accès public du sous-domaine `r2.dev`, puis vérifier le preflight CORS, le refus sans authentification et un upload de recette via Worker.
4. Vérifier une image et une vidéo de test depuis le web, puis depuis Android; confirmer que l’URL publiée répond et qu’aucune référence historique n’a changé. Supprimer uniquement les objets de test créés pour la recette si cela est sûr.
5. Vérifier la publication GitHub Pages et le workflow/build Android après la fusion. Aucun média historique ne doit être copié et aucune référence Supabase ne doit être remplacée.
