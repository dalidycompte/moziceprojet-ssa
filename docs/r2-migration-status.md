# État de reprise — migration média R2

Dernière vérification : 30 décembre 2026. Branche locale : `feature/cloudflare-r2-media`, basée sur `main` à `8ad498c`.

## Avancement

Le correctif portrait est déjà sur `main` dans le commit `7a0a91d` (« afficher les portraits en entier sur desktop »). Le chantier R2 est préparé sur `feature/cloudflare-r2-media`, sans modification de `main`. La migration SQL `20261230194603_r2_media_reference_check` est déjà appliquée au projet Supabase `mozice` (`quvckpanhylwkrjilkoi`) et sa définition a été vérifiée en lecture seule.

Une revue de sécurité a conduit à durcir le flux : les fichiers sont envoyés vers une clé de staging distincte, puis copiés sous une clé publiée après validation; un lien PUT réutilisé ne réécrit donc pas l’URL publique. Une identité de métadonnées incompatible ne déclenche plus de suppression. La suppression R2 par le Worker répond maintenant `503` jusqu’à ce que les contrôles de références et la suppression puissent être coordonnés atomiquement. Le script de migration est épinglé au projet Supabase et au bucket Mozice attendus, reconnaît les URL source avec query/fragment, vérifie le nombre de lignes mises à jour et exige une attestation après suspension effective des écritures de références.

Les validations relancées après ces corrections passent : 6 tests média, `tsc --noEmit`, `pnpm build`, `node --check` du script, `git diff --check` et `wrangler deploy --dry-run`. Le Worker a été compilé sans déploiement. Le build conserve ses avertissements Vite habituels (`__dirname` et chunks de plus de 500 kB).

## État des données et Cloudflare

L’inventaire Supabase vérifié en lecture seule compte 31 objets dans `images` (maximum 2 077 433 octets) et 3 objets dans `videos` (maximum 33 341 724 octets). Aucun dépassement des limites du script n’a été relevé. Aucune copie R2, mise à jour de référence ou suppression d’objet source n’a été exécutée; les médias publiés et leurs références Supabase restent en place.

L’inspection Cloudflare live du 30 décembre confirme le bucket `mozice-pro-media` en région `WEUR`, classe `Standard`; il n’a pas de domaine personnalisé et `r2.dev` est désactivé. Une règle CORS R2 `mozice-web-uploads` est présente pour `PUT` depuis `https://mozice.com`, avec les six en-têtes requis, `ETag` exposé et `MaxAgeSeconds=3600`. Cette vérification résout la divergence dans les notes précédentes. Aucune zone DNS `mozice.com` n’est accessible dans le compte et aucun Worker Mozice n’y est déployé. `media.mozice.com` et `media-api.mozice.com` restent des candidats, pas des valeurs approuvées. Il reste à approuver les domaines CDN et API, confirmer l’origine exacte Android/WebView, ajouter cette origine au CORS R2 et au futur `ALLOWED_ORIGINS` du Worker, et configurer les secrets serveur de façon sécurisée.

Tant que `VITE_MEDIA_WORKER_URL` est absent, les nouveaux uploads utilisent toujours Supabase. Les clés R2 et la clé `service_role` ne sont pas présentes dans le dépôt ni dans le client. Aucun Worker n’a été publié et aucun secret n’a été transmis dans le chat.

## Sources et provenance

Les constats de code proviennent du dépôt GitHub `dalidycompte/moziceprojet-ssa` et des snapshots de la tâche Manus source `KYuHTY9JMHEVNrN4DZVoRH` (runbook, script de migration, Worker et client R2); la tâche antérieure est `ZZpqVbWUCUzmYwmpEbrisi`. Les vérifications Supabase ont utilisé le connecteur Supabase en lecture seule (`list_projects`, `list_migrations` et requêtes `execute_sql`) sur `quvckpanhylwkrjilkoi`. L’état Cloudflare est issu des inspections du connecteur Cloudflare consignées dans `mozice-r2-finalize-notes.md`; aucune écriture Cloudflare n’a été effectuée.
