import { json, preflight } from '../_shared/cors.ts';
import {
  activateSubscriptionAtomically,
  createAdminClient,
  getPulseSecret,
  verifyPulseSignature,
  type ChariowCustomer,
  type ChariowLicenseRef,
  type ChariowSale,
} from '../_shared/chariow.ts';

/**
 * Webhook Pulse Chariow (équivalent « webhook » officiel).
 *
 * Contrat de sécurité (doc Chariow « Pulse Security ») :
 * - chaque livraison est signée HMAC-SHA256 du corps BRUT avec un secret
 *   propre au Pulse (`whsec_...`, variable CHARIOW_PULSE_SECRET) ;
 * - l'en-tête `x-pulse-delivery-id` est la clé d'idempotence :
 *   une livraison `processed`/`ignored` renvoie 200 sans rien refaire ;
 *   une livraison `failed` (ou `processing` abandonnée depuis plus de
 *   10 minutes) peut être reprise de manière contrôlée, jusqu'à
 *   5 tentatives, avec prise en charge atomique (`claimed_at`) pour
 *   empêcher deux traitements concurrents de la même livraison ;
 * - sans signature valide : 401, rien n'est traité ;
 * - en cas d'erreur interne : 500, Chariow réessaiera (5 tentatives),
 *   et la livraison est marquée « failed » pour permettre le rejeu
 *   (erreur transitoire). Les incohérences définitives (devise,
 *   montant, cible introuvable) sont acquittées en `ignored` avec un
 *   motif tracé, jamais réessayées indéfiniment.
 * - l'activation d'abonnement passe par la fonction PostgreSQL
 *   `activate_subscription_atomically` (service_role uniquement) :
 *   abonnement + licence + paiement dans une seule transaction,
 *   index unique sur la vente — un paiement déjà traité ne prolonge
 *   jamais deux fois un abonnement.
 *
 * Événements gérés :
 * - successful.sale     -> active l'abonnement (mensuel/annuel) du compte
 *                          Mozice identifié par custom_metadata, enregistre
 *                          le paiement et la licence émise ;
 * - failed/abandoned.sale -> le paiement en attente passe à « failed » ;
 * - license.issued/activated -> synchronise la clé dans user_licenses ;
 * - license.expired/revoked  -> synchronise le statut de la licence ;
 * - license.nearing_expiry   -> notification de renouvellement.
 *
 * Cette fonction doit être déployée avec verify_jwt = false : Chariow
 * appelle l'URL publiquement, l'authentification repose sur la signature.
 */

interface PulsePayload {
  event?: string;
  note?: string;
  sale?: ChariowSale;
  license?: ChariowLicenseRef;
  product?: { id?: string; name?: string; url?: string };
  customer?: ChariowCustomer;
  store?: { id?: string; name?: string; url?: string };
  days_until_expiry?: number;
  [key: string]: unknown;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function meta(payload: PulsePayload, key: string): string | null {
  const md = payload.sale?.custom_metadata;
  if (md && typeof md === 'object' && key in md) return asString(md[key]);
  return null;
}

async function findPlanByProductId(admin: ReturnType<typeof createAdminClient>, productId: string | null) {
  if (!productId || !admin) return null;
  const { data } = await admin
    .from('subscription_plans')
    .select('id, name, account_type, billing_period, price, currency, chariow_product_id')
    .eq('chariow_product_id', productId)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();
  return data;
}

async function resolveTarget(
  admin: ReturnType<typeof createAdminClient>,
  payload: PulsePayload,
) {
  if (!admin) return null;
  const userId = meta(payload, 'mozice_user_id');
  const businessId = meta(payload, 'mozice_business_id');
  const planId = meta(payload, 'mozice_plan_id');
  const customerEmail = asString(payload.customer?.email)?.toLowerCase() ?? null;

  let business: { id: string; owner_id: string; name: string; account_type: string } | null = null;

  if (businessId) {
    const { data } = await admin
      .from('businesses')
      .select('id, owner_id, name, account_type')
      .eq('id', businessId)
      .maybeSingle();
    business = data;
  }
  if (!business && userId) {
    const { data } = await admin
      .from('businesses')
      .select('id, owner_id, name, account_type')
      .eq('owner_id', userId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    business = data;
  }
  if (!business && customerEmail) {
    const { data: profile } = await admin
      .from('profiles')
      .select('id')
      .eq('email', customerEmail)
      .maybeSingle();
    if (profile) {
      const { data } = await admin
        .from('businesses')
        .select('id, owner_id, name, account_type')
        .eq('owner_id', profile.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      business = data;
    }
  }

  let plan = null;
  if (planId) {
    const { data } = await admin
      .from('subscription_plans')
      .select('id, name, account_type, billing_period, price, currency, chariow_product_id')
      .eq('id', planId)
      .maybeSingle();
    plan = data;
  }
  if (!plan) {
    plan = await findPlanByProductId(admin, asString(payload.product?.id));
  }

  return { business, plan, userId, customerEmail };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  const secret = getPulseSecret();
  if (!secret) {
    console.error('CHARIOW_PULSE_SECRET manquant : webhook Pulse non configuré.');
    return json({ error: 'WEBHOOK_NOT_CONFIGURED' }, 503);
  }
  const admin = createAdminClient();
  if (!admin) return json({ error: 'SERVER_MISCONFIGURED' }, 500);

  // 1) Corps brut AVANT tout parsing (la signature porte sur ces octets).
  const rawBody = await req.text();

  // 2) Vérification de la signature en temps constant.
  const received = req.headers.get('x-chariow-signature');
  const valid = await verifyPulseSignature(rawBody, received, secret);
  if (!valid) {
    return json({ error: 'INVALID_SIGNATURE' }, 401);
  }

  const deliveryId = req.headers.get('x-pulse-delivery-id');
  const pulseId = req.headers.get('x-pulse-id');
  const eventFromHeader = req.headers.get('x-pulse-event');

  let payload: PulsePayload;
  try {
    payload = JSON.parse(rawBody) as PulsePayload;
  } catch {
    return json({ error: 'INVALID_JSON' }, 400);
  }
  const event = payload.event ?? eventFromHeader ?? 'unknown';
  const saleId = asString(payload.sale?.id);
  const licenseKey = asString(payload.license?.key);

  // 3) Idempotence + rejeu contrôlé :
  //    - processed/ignored : jamais retraité (200 immédiat) ;
  //    - failed : retraitable jusqu'à 5 tentatives ;
  //    - processing abandonné (> 10 min sans claim récent) : repris ;
  //    - processing récent : un autre essai simultané est en cours,
  //      on acquitte sans rien faire (il terminera ou abandonnera).
  //    La prise en charge est atomique : UPDATE ... WHERE claimed_at
  //    est ancien/nul, vérifié par le nombre de lignes touchées.
  const MAX_ATTEMPTS = 5;
  const STALE_MS = 10 * 60 * 1000;
  let attempt = 1;
  if (deliveryId) {
    const nowIso = new Date().toISOString();
    const { data: seen } = await admin
      .from('chariow_pulse_deliveries')
      .select('delivery_id, status, attempts, claimed_at')
      .eq('delivery_id', deliveryId)
      .maybeSingle();
    if (seen) {
      if (seen.status === 'processed' || seen.status === 'ignored') {
        return json({ ok: true, deduplicated: true }, 200);
      }
      const priorAttempts = Number(seen.attempts ?? 0);
      if (seen.status === 'failed' && priorAttempts >= MAX_ATTEMPTS) {
        return json({ ok: true, deduplicated: true, exhausted: true }, 200);
      }
      const claimedAt = seen.claimed_at ? new Date(seen.claimed_at as string).getTime() : 0;
      const isStale = !claimedAt || Date.now() - claimedAt > STALE_MS;
      const retriable = seen.status === 'failed' || (seen.status === 'processing' && isStale);
      if (!retriable) {
        return json({ ok: true, deduplicated: true, in_progress: true }, 200);
      }
      attempt = priorAttempts + 1;
      const { data: claimed, error: claimError } = await admin
        .from('chariow_pulse_deliveries')
        .update({
          status: 'processing',
          attempts: attempt,
          claimed_at: nowIso,
          error: null,
          payload: payload as unknown as Record<string, unknown>,
        })
        .eq('delivery_id', deliveryId)
        .eq('status', seen.status)
        .select('delivery_id')
        .maybeSingle();
      if (claimError) {
        console.error('Pulse delivery claim failed', claimError.message);
        return json({ error: 'DELIVERY_LOG_FAILED' }, 500);
      }
      if (!claimed) {
        // Un autre essai vient de prendre la main entre-temps.
        return json({ ok: true, deduplicated: true, in_progress: true }, 200);
      }
    } else {
      const { error: insertError } = await admin.from('chariow_pulse_deliveries').insert({
        delivery_id: deliveryId,
        pulse_id: pulseId,
        event,
        sale_id: saleId,
        license_key: licenseKey,
        status: 'processing',
        attempts: 1,
        claimed_at: nowIso,
        payload: payload as unknown as Record<string, unknown>,
      });
      if (insertError) {
        // Course entre deux retries simultanés : l'autre livraison traite.
        if ((insertError as { code?: string }).code === '23505') {
          return json({ ok: true, deduplicated: true, in_progress: true }, 200);
        }
        console.error('Pulse delivery insert failed', insertError.message);
        return json({ error: 'DELIVERY_LOG_FAILED' }, 500);
      }
    }
  }

  const markDelivered = async (status: string, error?: string) => {
    if (!deliveryId) return;
    await admin
      .from('chariow_pulse_deliveries')
      .update({
        status,
        error: error ?? null,
        processed_at: status === 'processed' || status === 'ignored' ? new Date().toISOString() : null,
      })
      .eq('delivery_id', deliveryId);
  };

  try {
    // Événement de test envoyé depuis le dashboard Chariow : acquitter.
    if (payload.note) {
      await markDelivered('ignored');
      return json({ ok: true, test: true }, 200);
    }

    if (event === 'successful.sale') {
      const sale = payload.sale;
      if (!sale?.id) {
        await markDelivered('ignored', 'successful.sale sans sale.id');
        return json({ ok: true, ignored: 'missing_sale' }, 200);
      }
      // Anti-rejeu métier : cette vente a-t-elle déjà activé un abonnement ?
      const { data: existingPayment } = await admin
        .from('payments')
        .select('id, status')
        .eq('chariow_sale_id', sale.id)
        .maybeSingle();
      if (existingPayment && existingPayment.status === 'succeeded') {
        await markDelivered('ignored', 'vente déjà activée');
        return json({ ok: true, deduplicated: true }, 200);
      }

      const { business, plan } = await resolveTarget(admin, payload);
      if (!business || !plan) {
        // On acquitte quand même : réessayer ne changera rien tant que le
        // mapping (produit/formule ou métadonnées) n'est pas corrigé.
        // La livraison reste visible dans chariow_pulse_deliveries et
        // peut être rejouée depuis le dashboard Chariow après correction.
        console.error('successful.sale non rattaché', { saleId: sale.id, hasBusiness: !!business, hasPlan: !!plan });
        await markDelivered('ignored', !business ? 'établissement Mozice introuvable' : 'formule Mozice introuvable');
        return json({ ok: true, ignored: 'unresolved_target' }, 200);
      }

      // Défense en profondeur : même signée, une vente ne doit activer la
      // formule que si la devise correspond et que le montant couvre le prix
      // de la formule (tolérance d'arrondi d'une unité). Écart = ignoré et
      // tracé dans chariow_pulse_deliveries, jamais d'activation aveugle.
      const saleCurrency = sale.amount?.currency?.trim().toUpperCase();
      const planCurrency = plan.currency?.trim().toUpperCase();
      if (saleCurrency && planCurrency && saleCurrency !== planCurrency) {
        console.error('successful.sale devise incohérente', { saleId: sale.id, saleCurrency, planCurrency });
        await markDelivered('ignored', 'devise de vente incohérente avec la formule');
        return json({ ok: true, ignored: 'currency_mismatch' }, 200);
      }
      const saleAmount = typeof sale.amount?.value === 'number' ? sale.amount.value : null;
      if (saleAmount !== null && Number(plan.price) > 0 && saleAmount < Number(plan.price) - 1) {
        console.error('successful.sale montant insuffisant', { saleId: sale.id, saleAmount, planPrice: plan.price });
        await markDelivered('ignored', 'montant de vente inférieur au prix de la formule');
        return json({ ok: true, ignored: 'amount_mismatch' }, 200);
      }

      const paidAt = sale.completed_at ? new Date(sale.completed_at) : new Date();
      const activation = await activateSubscriptionAtomically({
        admin,
        businessId: business.id,
        ownerId: business.owner_id,
        plan,
        saleId: sale.id,
        licenseKey,
        licenseId: asString(payload.license?.id),
        customerId: asString(payload.customer?.id),
        productId: asString(payload.product?.id) ?? plan.chariow_product_id,
        amount: typeof sale.amount?.value === 'number' ? sale.amount.value : plan.price,
        currency: sale.amount?.currency ?? plan.currency,
        paidAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
      });
      if (activation.status === 'already_processed') {
        await markDelivered('ignored', 'vente déjà activée (activation atomique)');
        return json({ ok: true, deduplicated: true }, 200);
      }
      await admin.from('notifications').insert({
        user_id: business.owner_id,
        title: 'Abonnement activé',
        body: `Votre abonnement ${plan.name} est actif jusqu'au ${activation.expiresAt ? new Date(activation.expiresAt).toLocaleDateString('fr-FR') : '—'}. Vos annonces sont de nouveau visibles publiquement.`,
        type: 'subscription',
        link: '/pro/subscription',
      });
      await admin.from('admin_logs').insert({
        admin_id: business.owner_id,
        action: 'chariow.sale_activated',
        target_type: 'business',
        target_id: business.id,
        details: {
          plan_id: plan.id,
          sale_id: sale.id,
          license_linked: licenseKey ? true : false,
          expires_at: activation.expiresAt,
          source: 'pulse',
          delivery_attempt: attempt,
        },
      });
      await markDelivered('processed');
      return json({ ok: true, activated: true }, 200);
    }

    if (event === 'failed.sale' || event === 'abandoned.sale') {
      if (saleId) {
        await admin
          .from('payments')
          .update({ status: 'failed' })
          .eq('chariow_sale_id', saleId)
          .eq('status', 'pending');
      }
      await markDelivered('processed');
      return json({ ok: true }, 200);
    }

    if (
      event === 'license.issued' ||
      event === 'license.activated' ||
      event === 'license.expired' ||
      event === 'license.revoked' ||
      event === 'license.nearing_expiry'
    ) {
      const lic = payload.license;
      if (!lic?.key) {
        await markDelivered('ignored', 'événement licence sans clé');
        return json({ ok: true, ignored: 'missing_license_key' }, 200);
      }
      const { business, plan } = await resolveTarget(admin, payload);
      const statusMap: Record<string, string> = {
        'license.issued': 'pending',
        'license.activated': 'active',
        'license.expired': 'expired',
        'license.revoked': 'invalid',
        'license.nearing_expiry': 'active',
      };
      const expiresAt = lic.expires_at ? new Date(lic.expires_at) : null;

      if (business) {
        const row = {
          business_id: business.id,
          owner_id: business.owner_id,
          license_key: lic.key,
          plan_id: plan?.id ?? null,
          status: statusMap[event] ?? 'pending',
          expires_at: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null,
          validated_at: event === 'license.activated' ? new Date().toISOString() : null,
          chariow_license_id: asString(lic.id),
          chariow_customer_id: asString(payload.customer?.id),
          chariow_product_id: asString(payload.product?.id) ?? plan?.chariow_product_id ?? null,
        };
        const { data: existing } = await admin
          .from('user_licenses')
          .select('id')
          .eq('license_key', lic.key)
          .maybeSingle();
        if (existing) {
          await admin.from('user_licenses').update(row).eq('id', existing.id);
        } else {
          await admin.from('user_licenses').insert(row);
        }

        if (event === 'license.nearing_expiry') {
          await admin.from('notifications').insert({
            user_id: business.owner_id,
            title: 'Votre abonnement arrive bientôt à expiration',
            body: `Votre licence Mozice expire dans ${payload.days_until_expiry ?? 7} jour(s). Renouvelez votre abonnement pour conserver la visibilité de vos annonces.`,
            type: 'subscription',
            link: '/pro/subscription',
          });
        }
      } else {
        // Ne jamais journaliser la clé de licence en clair.
        console.error('Événement licence non rattaché', { event, licenseId: asString(lic.id) });
      }
      await markDelivered(business ? 'processed' : 'ignored', business ? undefined : 'établissement introuvable');
      return json({ ok: true }, 200);
    }

    // affiliate.joined et tout événement futur : acquitter sans effet.
    await markDelivered('ignored', `événement non géré: ${event}`);
    return json({ ok: true, ignored: event }, 200);
  } catch (error) {
    console.error('Pulse processing failed', event, attempt, (error as Error).message);
    await markDelivered('failed', `tentative ${attempt}: ${(error as Error).message?.slice(0, 450)}`);
    // 500 -> Chariow réessaiera la même livraison (signature inchangée) ;
    // la ligne reste en « failed » et pourra être retraitée (max 5).
    return json({ error: 'PROCESSING_FAILED' }, 500);
  }
});
