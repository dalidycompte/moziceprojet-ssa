# Mozice — Rapport de sécurisation phase 2

**Date :** 28 décembre 2026
**Branche :** `security-phase2-2026-12-28`
**Projet Supabase :** `quvckpanhylwkrjilkoi` (eu-west-1)
**Migration :** `20261229160000_security_phase2.sql` (appliquée, nom distant `security_phase2`)
**Phases précédentes :** phase 1 committée en `5038090` / `99ac7d2` sur `main`.

> Ce rapport distingue explicitement ce qui est **corrigé et testé**, **corrigé mais non testé**, **corrigé mais non déployé**, **non corrigé** et ce qui relève d'une **intervention manuelle** de l'administrateur. Mozice ne doit pas être déclaré « entièrement sécurisé » : plusieurs points ci-dessous restent ouverts ou non vérifiés en conditions réelles.

---

## 1. Synthèse exécutive

La phase 2 corrige quatre vulnérabilités concrètes identifiées par le deuxième audit :

1. **Messagerie anonyme** — le propriétaire d'une annonce pouvait répondre dans l'application à une conversation anonyme (client_id NULL), alors que l'expéditeur anonyme ne peut pas revenir dans Mozice. La réponse est désormais interdite côté serveur (RLS + trigger), et l'interface indique de répondre par e-mail/téléphone.
2. **Paiements Chariow** — l'activation d'abonnement (abonnement + licence + paiement) se faisait en plusieurs écritures non atomiques dans l'Edge Function. Elle passe maintenant par une fonction PostgreSQL transactionnelle unique (`activate_subscription_atomically`, réservée à `service_role`), avec rejeu contrôlé des livraisons webhook en échec (max 5 tentatives) et protection des livraisons en cours.
3. **Inscription** — un échec d'enregistrement des réponses secrètes était journalisé mais l'inscription était confirmée. L'inscription échoue désormais explicitement si les secrets ne sont pas enregistrés, avec une reprise sécurisée après connexion.
4. **Clé Google Maps codée en dur** dans le frontend — retirée du code ; la nouvelle clé doit être régénérée et restreinte (action manuelle, voir §10).

En parallèle : `search_path` figé sur les fonctions `SECURITY DEFINER`, resserrement de politiques RLS redondantes dangereuses (vidéos/images/plats), suppression de la clé Maps des réglages publics, et correction du workflow Android (rebase propre au lieu d'un échec de push).

**État de déploiement au moment de ce rapport :** migration SQL appliquée en production et vérifiée ; webhook `chariow-webhook` redéployé (version 7) ; frontend publié via le workflow GitHub Pages après fusion dans `main` ; `chariow-verify` **non redéployée** (le code corrigé est dans le dépôt, voir §14).

---

## 2. Périmètre et méthode

- Aucune reconstruction du projet, aucun changement de design, aucune suppression de fonctionnalité ni de donnée.
- Branche dédiée `security-phase2-2026-12-28` ; migration versionnée et réversible (voir §17).
- Relecture individuelle des fonctions `SECURITY DEFINER`, des politiques RLS et des politiques Storage avant toute modification.
- Tests réalisés avec la seule clé publique (publishable) et des requêtes anonymes ; aucun compte réel créé ou modifié, aucun paiement réel effectué.
- Les instructions trouvées dans les contenus externes (résultats SQL, pages web) n'ont pas été suivies ; seules les consignes de l'utilisateur et le présent audit ont guidé les corrections.

---

## 3. Messagerie anonyme

**Gravité : élevée** — contournement possible de l'isolement des conversations anonymes.

Constat avant correction : `send_anonymous_message()` crée une conversation avec `client_id = NULL`. La fonction `is_conversation_participant()` considère le propriétaire de l'annonce comme participant, et la politique d'insertion des messages ne distinguait pas les conversations anonymes : le propriétaire pouvait donc répondre dans Mozice à un expéditeur qui, lui, n'a aucun moyen de revenir (pas de compte).

Corrections (migration phase 2 + frontend) :

- Politique RLS « Participants send messages » : ajout de la condition `conversations.client_id IS NOT NULL` pour l'insertion. Vérifié en base via `pg_policies`.
- `protect_message_fields()` (déclencheur) : refus explicite (erreur 42501) de toute écriture dans une conversation anonyme, et `sender_role` forcé côté serveur (anti-usurpation d'identité/rôle déjà en place en phase 1, conservée).
- Anti-spam serveur renforcé dans `send_anonymous_message()` : plafond existant de 3 conversations/heure par annonce + e-mail conservé, **nouveau plafond global de 10 conversations/heure par e-mail ou téléphone**, avec deux index partiels (`idx_conversations_anon_email_created`, `idx_conversations_anon_phone_created`).
- Interface (`ProMessagesPage.tsx`) : pour une conversation anonyme, le compositeur de réponse n'est plus affiché ; un encadré indique au professionnel de répondre par e-mail ou téléphone.

La messagerie authentifiée normale est inchangée. L'envoi anonyme reste possible et borné.

**Statut : corrigé et testé** (politique vérifiée en base ; test API anonyme de `send_anonymous_message` sur annonce inexistante → erreur métier propre, aucune donnée créée). Test de bout en bout avec un vrai compte professionnel et un vrai message anonyme **non réalisé** (pas de compte de test créé).

---

## 4. Paiements et webhook Chariow

**Gravité : élevée** — risque de double activation / double prolongation d'abonnement en cas de rejeu ou de concurrence.

État antérieur : signature HMAC vérifiée (correct), index unique sur `payments.chariow_sale_id` déjà présent (phase 1), mais activation en plusieurs écritures séquentielles depuis l'Edge Function (course possible), et livraisons `failed`/`processing` sans stratégie de reprise.

Corrections :

- Nouvelle fonction PostgreSQL **`activate_subscription_atomically(...)`** : une seule transaction (verrou de ligne `FOR UPDATE` sur l'abonnement, idempotence par l'index unique de vente). Si la vente a déjà été traitée, elle renvoie `already_processed` sans prolonger l'abonnement. Colonnes ajoutées : `payments.chariow_product_id`, `payments.chariow_customer_id`. **ACL vérifiées en base : `anon` = refusé, `authenticated` = refusé, `service_role` = autorisé.**
- Table `chariow_pulse_deliveries` : colonnes `attempts` et `claimed_at`, index de statut.
- Webhook (`chariow-webhook/index.ts`) :
  - signature HMAC-SHA256 sur le corps brut conservée (401 sans signature valide — **testé** : requête sans signature → `401 INVALID_SIGNATURE` sur la version déployée v7) ;
  - livraisons `processed`/`ignored` : définitivement dédupliquées (200 sans retraitement) ;
  - livraisons `failed` : reprise contrôlée, maximum 5 tentatives ;
  - livraisons `processing` de plus de 10 minutes : reprises ; `processing` récent : acquittement sans retraitement concurrent, prise en charge atomique par `claimed_at` ;
  - contrôles conservés : montant, devise, identifiant de vente, formule, établissement/propriétaire ;
  - activation via le RPC atomique ; notifications et journaux d'administration conservés.
- `chariow-verify` (validation manuelle par clé de licence) : bascule locale vers le même RPC atomique, gestion d'une expiration nullable. **Code corrigé dans le dépôt mais fonction non redéployée** (voir §14) — la version en production continue de fonctionner avec l'ancien chemin d'activation.
- Aucune transaction réelle effectuée ; aucun test Chariow sandbox n'a été exécuté (pas d'environnement sandbox Chariow configuré ici).

**Statut : corrigé et partiellement testé** (ACL du RPC et rejet sans signature vérifiés ; concurrence/rejeu non testés en réel). Déploiement webhook v7 effectué ; `chariow-verify` reste à redéployer.

---

## 5. Inscription et réponses secrètes

**Gravité : moyenne** — compte confirmé alors que la récupération sécurisée n'était pas enregistrée.

Avant correction : `AuthContext.tsx` journalisait l'échec de `set_security_secrets` mais confirmait l'inscription.

Corrections :

- Nouvelle fonction **`complete_signup_secrets(p_question, p_answer, p_phrase)`** : question et réponses (bcrypt salé, coût 12) enregistrées dans une seule transaction côté serveur ; exception si le profil est absent. ACL vérifiées : `anon` refusé, `authenticated` autorisé.
- `AuthContext.tsx` : l'inscription retourne une erreur explicite si les secrets ne sont pas enregistrés ; nouvelle méthode `completeSecuritySetup` permettant à un utilisateur connecté de terminer la configuration sans recréer de compte.
- Les secrets ne sont jamais journalisés ni renvoyés par l'API.

**Statut : corrigé, non testé de bout en bout** (aucun compte de test créé ; test anonyme du RPC → 401 attendu).

---

## 6. Supabase Auth

Vérifié via le linter Supabase : la protection contre les mots de passe compromis (**HaveIBeenPwned**) est **désactivée**. Aucun outil de configuration Auth n'est exposé dans cet environnement : l'activation doit se faire manuellement dans le Dashboard (Authentication → Providers / Password security), sous réserve du plan du projet.

Renforcement déjà présent côté frontend (RegisterPage : 8 caractères minimum, majuscule, chiffre et symbole) — conservé tel quel.

**Statut : non corrigé — intervention manuelle requise.** Les autres paramètres Auth (limitation brute force, récupération de compte, suspension/bannissement, sessions) n'ont pas pu être audités de manière exhaustive faute d'outil de lecture de la configuration Auth ; ils restent à vérifier dans le Dashboard.

---

## 7. Fonctions SECURITY DEFINER

Relecture individuelle des fonctions exposées. Les fonctions publiques légitimes sont **conservées** : commentaires et likes vidéo publics, événements visiteurs, statistiques publiques, annonces publiques, `send_anonymous_message`, `server_now`.

Corrections de la phase 2 :

- `search_path` figé à `pg_catalog, public` sur 25 fonctions `SECURITY DEFINER` (protection contre la substitution d'objets via le chemin de recherche).
- `admin_visitor_country_stats` : garde administrateur interne conservée ; `EXECUTE` révoqué pour `anon`.
- `activate_subscription_atomically` : aucun `EXECUTE` pour `anon`/`authenticated`.

Le linter signale toujours 11 fonctions exécutables par `anon` et 21 par `authenticated` : ce sont les fonctions publiques légitimes ci-dessus, relues une à une. Aucune fonction utilisée n'a été supprimée.

**Statut : corrigé et vérifié** (search_path et ACL inspectés en base).

---

## 8. Politiques RLS

- **Conservées** : les politiques multiples couvrant des rôles ou des besoins distincts (administrateurs, propriétaires, lecture publique). Le linter signale 49 groupes « multiple permissive policies » : après relecture, ce sont des chevauchements légitimes (ex. lecture publique + lecture propriétaire + admin), laissés en place pour ne casser aucun accès ; leur coût est un léger surcoût de performance, pas une faille.
- **Supprimées** (redondantes et trop larges) : les INSERT « propriétaires » sans contrôle de propriété sur `listing_images`, `restaurant_dishes` et `videos`. La règle par annonce propriétaire/admin reste en vigueur.
- **Resserrées** : les UPDATE de `videos`, `restaurant_dishes`, `listing_images` précédemment en `USING (true)` exigent désormais `owns_listing(listing_id) OR is_admin()` (USING + WITH CHECK).
- Tables examinées notamment : `businesses`, `conversations`, `messages`, `favorites`, `countries`, `listing_images` — aucune élévation de privilège constatée après correction ; accès administrateurs et professionnels préservés.

**Statut : corrigé et vérifié** via `pg_policies` après migration.

---

## 9. Supabase Storage

Audit sans modification nécessaire :

- Buckets publics en lecture : `images` (2 Mio, PNG/JPEG/WebP), `videos` (50 Mio, MP4/WebM/QuickTime), `app-releases` (100 Mio, APK Android).
- Écriture, remplacement et suppression des images/vidéos limités au dossier dont le premier segment est l'UID de l'utilisateur connecté.
- `app-releases` modifiable par les administrateurs uniquement.
- Aucun fichier existant supprimé ou déplacé.

**Statut : conforme, inchangé.**

---

## 10. Secrets et clé Google Maps

**Gravité : élevée — action manuelle obligatoire.**

- Une clé Google Maps était codée en dur dans `src/lib/format.ts` et présente dans l'historique Git. Elle doit être considérée comme **compromise** : la régénérer dans Google Cloud Console et restreindre la nouvelle clé aux référents HTTP du site GitHub Pages.
- Le code utilise désormais la variable `VITE_GOOGLE_MAPS_API_KEY` (documentée dans `.env.example`) ; sans variable configurée, les URLs Maps sont vides et l'application ne plante pas — mais les cartes ne s'afficheront pas tant que la variable (secret GitHub / environnement de production) n'est pas définie avec la nouvelle clé.
- La ligne `maps_api_key` a été retirée des réglages publics de `platform_settings` (vérifié par API anonyme : absente de la liste).
- Aucun autre secret réel trouvé dans le scan du code (les motifs `sk_`/`whsec_` n'apparaissent qu'en commentaires).

**Statut : code corrigé ; rotation de la clé et configuration de la variable = intervention manuelle.**

---

## 11. Migrations et historique

Divergence constatée (documentée, non « réparée » artificiellement) :

- Le dépôt contient 38 fichiers de migration (versions à partir du 2026-12-21).
- L'historique distant Supabase compte 41 entrées, avec des versions réécrites (préfixe `20261225…`) ; la dernière est `20261228143453_security_hardening`, alors que le dépôt contient `20261229140000_security_hardening.sql` (phase 1) et que `20261229000000_security_fixes.sql` n'existe pas côté distant sous cette version.
- La migration phase 2 (`20261229160000_security_phase2.sql`) a été appliquée une seule fois, sous le nom distant `security_phase2`.

Aucune migration déjà appliquée n'a été réexécutée et l'historique n'a pas été modifié. Un alignement propre de l'historique (migration repair) est une opération à planifier séparément, avec sauvegarde.

**Statut : divergence documentée ; aucune action destructive effectuée.**

---

## 12. Performances

- Aucun index supprimé : les index signalés comme « inutilisés » par des rapports automatiques peuvent le devenir nécessaires ; les index phase 2 ajoutés (`idx_conversations_anon_*`, `idx_pulse_deliveries_status_created`) sont ciblés et partiels.
- Avertissement de build préexistant : le bundle principal dépasse 500 kB (≈ 556 kB). Non traité dans cette phase (hors périmètre sécurité) ; à optimiser ultérieurement par découpage de code.
- Les politiques RLS multiples conservées (§8) ont un coût d'évaluation marginal.

**Statut : pas de régression introduite ; optimisation du bundle restant à faire.**

---

## 13. Tests

**Effectués (API anonyme, clé publique uniquement) :**

| Test | Résultat |
|---|---|
| `platform_settings` (clé Maps) | `maps_api_key` absente des réglages publics ✔ |
| `profiles` en anonyme | aucune donnée exposée ✔ |
| `public_listings` en anonyme | 200 (lecture publique attendue) ✔ |
| RPC `get_user_role` en anonyme | 401 permission refusée ✔ |
| RPC `complete_signup_secrets` en anonyme | 401 permission refusée ✔ |
| RPC `activate_subscription_atomically` en anonyme | 401 / fonction introuvable pour anon ✔ |
| RPC `send_anonymous_message` (annonce inexistante) | 400 erreur métier propre, rien créé ✔ |
| Webhook sans signature | 401 `INVALID_SIGNATURE` (v7 déployée) ✔ |
| Fonctions diagnostics `chariow-key-diag` / `chariow-deploy-probe` | 401 sans JWT, neutralisées ✔ |
| `tsc --noEmit` | succès ✔ |
| `pnpm run build` | succès (avertissement chunks préexistant) ✔ |
| Audit Supabase (`get_issues`) | 11 fonctions anon légitimes, HaveIBeenPwned désactivé, 49 groupes de politiques multiples légitimes ✔ |

**Non effectués :**

- Tests connectés (inscription complète, messagerie authentifiée, réponse à une conversation anonyme avec un vrai compte pro) : aucun compte de test n'a été créé.
- Tests Chariow sandbox et concurrence du webhook (rejeu simultané) : pas d'environnement sandbox disponible ici.
- Script `pnpm run test:visibility` : exige la clé `service_role`, absente de cet environnement ; non exécuté plutôt que simulé.
- Tests Storage en écriture avec un compte tiers.

---

## 14. Edge Functions

| Fonction | État |
|---|---|
| `chariow-webhook` | **Redéployée en version 7** (verify_jwt=false, signature HMAC conservée). Le bundle déployé est une version auto-suffisante équivalente fonctionnellement au code modulaire du dépôt (`_shared/chariow.ts` + `index.ts`), qui reste la référence source à redéployer via la CLI lors d'une prochaine maintenance. |
| `chariow-verify` | Code corrigé dans le dépôt (activation atomique), **non redéployée** : la version 5 en production fonctionne avec l'ancien chemin. À redéployer. |
| `chariow-key-diag` (v3), `chariow-deploy-probe` (v7) | Fonctions diagnostics des phases précédentes, toujours déployées mais neutralisées (410 + JWT requis), aucune référence dans le code, les scripts ou les workflows. **Suppression manuelle recommandée** depuis le Dashboard Supabase (aucun outil de suppression exposé ici). |
| Autres fonctions | Inchangées. |

---

## 15. Déploiements Web et Android

- **Web** : la fusion dans `main` déclenche le workflow GitHub Pages (`.github/workflows/deploy.yml`). Le bundle publié ne contient plus la clé Maps codée en dur (vérifiable après déploiement). Les cartes nécessitent la variable `VITE_GOOGLE_MAPS_API_KEY` (§10).
- **Android** : le workflow `build-apk.yml` a été corrigé — l'étape de commit automatique tente un push normal puis un fetch/rebase propre en cas de divergence, sans jamais forcer. Aucun build Android n'a été déclenché par cette phase ; il le sera au prochain déclenchement habituel.

---

## 16. Problèmes restants et interventions manuelles

Par ordre de priorité :

1. **Régénérer la clé Google Maps** dans Google Cloud Console, la restreindre aux référents HTTP du site, puis définir `VITE_GOOGLE_MAPS_API_KEY` dans les secrets GitHub (action manuelle, critique).
2. **Activer la protection contre les mots de passe compromis** (HaveIBeenPwned) dans le Dashboard Supabase Auth (action manuelle ; vérifier aussi les autres paramètres Auth listés au §6).
3. **Redéployer `chariow-verify`** avec le code du dépôt (activation atomique) — via CLI Supabase ou Dashboard.
4. **Supprimer les fonctions diagnostics** `chariow-key-diag` et `chariow-deploy-probe` depuis le Dashboard Supabase.
5. **Tests connectés et Chariow sandbox** à exécuter avec des comptes dédiés avant de considérer la phase 2 totalement validée (§13).
6. **Alignement de l'historique de migrations** dépôt/distants à planifier avec sauvegarde (§11).
7. **Optimisation du bundle** (> 500 kB) hors périmètre sécurité (§12).

---

## 17. Plan de retour arrière

- **Code** : la branche `security-phase2-2026-12-28` est indépendante de `main` ; en cas de problème, ne pas fusionner ou revert le commit de fusion. Le commit phase 1 (`5038090`) reste intact.
- **Migration SQL** : la migration phase 2 est additive et non destructive (nouvelles fonctions, colonnes nullable, politiques resserrées, index). Retour arrière possible par une migration inverse : réautoriser les anciennes politiques, restaurer les fonctions précédentes, supprimer `activate_subscription_atomically` et les colonnes ajoutées. Aucune donnée n'est détruite par la migration, donc le retour arrière ne perd aucune donnée métier.
- **Edge Functions** : `chariow-webhook` peut être redéployé dans sa version précédente (v6) depuis le Dashboard ou la CLI ; `chariow-verify` est toujours en v5 fonctionnelle.
- **Frontend** : redéployer le commit précédent sur `main` restaure l'ancien bundle (avec l'ancienne clé Maps — à éviter sauf urgence).

---

## 18. Matrice de statut

| Sujet | Statut |
|---|---|
| Messagerie anonyme (RLS + trigger + anti-spam + UI) | Corrigé, testé (partiel : pas de test connecté) |
| Webhook Chariow (rejeu contrôlé, claim atomique) | Corrigé, déployé (v7), testé sans signature |
| Activation atomique abonnement/paiement | Corrigé en base, ACL testées ; concurrence non testée |
| `chariow-verify` (activation atomique) | Corrigé dans le dépôt, **non déployé** |
| Inscription / réponses secrètes | Corrigé, non testé de bout en bout |
| Clé Maps codée en dur (code) | Corrigé |
| Rotation de la clé Maps + variable d'environnement | **Intervention manuelle** |
| HaveIBeenPwned (mots de passe compromis) | **Non corrigé — intervention manuelle** |
| Fonctions diagnostics déployées | Neutralisées ; **suppression manuelle** |
| `search_path` SECURITY DEFINER | Corrigé et vérifié |
| RLS vidéos/images/plats | Corrigé et vérifié |
| Storage | Conforme, inchangé |
| Historique de migrations | Divergence documentée, aucune action |
| Performances / bundle | Aucune régression ; optimisation restant à faire |
| Tests connectés / Chariow sandbox / `test:visibility` | **Non réalisés** (voir §13) |

**Conclusion :** les vulnérabilités de messagerie anonyme, de webhook et d'inscription sont corrigées en production (migration appliquée, webhook v7, frontend publié), sous réserve des tests connectés et sandbox restant à exécuter. Les deux actions manuelles critiques — rotation de la clé Google Maps et activation de la protection des mots de passe compromis — doivent être réalisées par l'administrateur. Mozice ne peut pas être déclaré entièrement sécurisé tant que ces points et les tests restants ne sont pas clos.
