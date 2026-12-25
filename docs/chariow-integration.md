# Intégration Chariow — Mozice

Paiement des abonnements professionnels (mensuel / annuel) via Chariow,
activation automatique du compte après confirmation du paiement.

Documentation officielle : <https://chariow.dev/> (API REST
`https://api.chariow.com/v1`, webhooks « Pulse »).

## Architecture

```
Navigateur (React)
   │  1. POST functions/v1/chariow-checkout { planId, businessId }
   ▼
Edge Function chariow-checkout ──POST /v1/checkout──► API Chariow
   │  2. renvoie checkout_url (step=payment) à ouvrir telle quelle
   ▼
Page de paiement hébergée Chariow
   │  3. paiement confirmé
   ▼
Edge Function chariow-webhook ◄── Pulse successful.sale (signé HMAC-SHA256)
   │  4. vérifie la signature (corps brut) + idempotence (x-pulse-delivery-id)
   │  5. active l'abonnement, enregistre payments + user_licenses (Supabase)
   ▼
Retour navigateur : /pro/subscription?payment=chariow&status=return
   (la page rafraîchit le statut ; aucune activation côté navigateur)

Filet manuel : la page Abonnement permet aussi de saisir la clé de
licence reçue par e-mail ; `chariow-verify` la valide côté serveur
(GET /v1/licenses/{licenseKey}) avant activation.
```

| Fonction | Auth | Rôle |
|---|---|---|
| `chariow-checkout` | JWT utilisateur (propriétaire de l'établissement) | Crée la session Chariow, transmet `custom_metadata` (IDs Mozice), enregistre un paiement `pending`. |
| `chariow-webhook` | Signature Pulse (`verify_jwt=false` au déploiement) | Active l'abonnement sur `successful.sale`, synchronise les licences, déduplique les livraisons. |
| `chariow-verify` | JWT utilisateur | Valide une clé de licence chez Chariow puis active (filet de sécurité). |

## Configuration à faire par l'exploitant (secrets)

Ne collez jamais ces valeurs dans le chat ni dans le code frontend.

1. **Clé API Chariow** — Dashboard Chariow > Settings > API Keys > Create.
   Scopes requis : `checkout.write`, `products.read`, `sales.read`,
   `licenses.read`, `licenses.write`.
   → Secret Supabase : `CHARIOW_API_KEY=sk_live_...`

2. **Produits Chariow** — Créez dans Chariow un produit de type
   « licence » par formule Mozice (mensuel/annuel × type d'activité),
   publié, avec le prix correspondant. Notez son identifiant `prd_...`.
   → Administration Mozice > Abonnements : renseignez
   « Identifiant produit Chariow » sur chaque formule.
   (Le champ historique « URL de paiement Chariow » n'est plus utilisé
   pour démarrer un paiement : l'URL vient de l'API `/v1/checkout`.)

3. **Pulse webhook** — Dashboard Chariow > Automations > Pulses > Add :
   - URL : `https://quvckpanhylwkrjilkoi.supabase.co/functions/v1/chariow-webhook`
   - Événements : `successful.sale`, `failed.sale`, `abandoned.sale`,
     `license.issued`, `license.activated`, `license.expired`,
     `license.revoked`, `license.nearing_expiry`
   - Copiez le **Signing secret** (`whsec_...`, Overview > Reveal).
   → Secret Supabase : `CHARIOW_PULSE_SECRET=whsec_...`

4. **Optionnel** — `MOZICE_APP_URL` (secret Supabase) : URL publique de
   l'application pour le retour après paiement si l'origine de la requête
   n'est pas fiable.

> Sans `CHARIOW_API_KEY`, `chariow-checkout` et `chariow-verify`
> répondent `503 CHARIOW_NOT_CONFIGURED` ; sans `CHARIOW_PULSE_SECRET`,
> le webhook répond `503`. Aucun paiement n'est jamais simulé.

## Synchronisation Supabase

Migration `20261225140000_chariow_sync.sql` :

- `payments` : `chariow_sale_id` (index unique partiel anti-doublon),
  `chariow_transaction_id`, `chariow_license_key`.
- `user_licenses` : `chariow_license_id`, `chariow_customer_id`,
  `chariow_product_id`.
- `chariow_pulse_deliveries` : journal des livraisons Pulse
  (`delivery_id` = `x-pulse-delivery-id`), RLS admin en lecture,
  écriture réservée à `service_role`.

L'activation (`activateSubscriptionFromChariow`, `_shared/chariow.ts`) :

- prolonge l'abonnement depuis sa date d'expiration si elle est future
  (renouvellement anticipé), sinon depuis la date du paiement ;
- calcule l'échéance selon `billing_period` (mensuel +1 mois,
  annuel +1 an) sauf si Chariow fournit `expires_at` (licences) ;
- crée au plus un paiement `succeeded` par vente Chariow ;
- notifie l'utilisateur et journalise dans `admin_logs`.

## Vérification rapide

1. Déployez les fonctions (voir historique Git / sortie de session).
2. Dashboard Chariow > Pulse > envoyez un événement de test :
   la livraison doit apparaître `processed`/`ignored` dans
   `chariow_pulse_deliveries` (statut 200 côté fonction).
3. Rejouez une vraie livraison `successful.sale` depuis l'onglet
   Deliveries : l'abonnement et le paiement apparaissent en base,
   un second rejeu ne crée aucun doublon.
4. Testez un paiement réel de bout en bout avec un produit de test.
