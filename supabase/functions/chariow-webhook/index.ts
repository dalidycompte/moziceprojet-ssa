import { json, preflight } from '../_shared/cors.ts';
import {
  activateSubscriptionFromChariow,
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
 * - l'en-tête `x-pulse-delivery-id` est la clé d'idempotence : une
 *   livraison déjà traitée renvoie 200 sans rien refaire ;
 * - sans signature valide : 401, rien n'est traité ;
 * - en cas d'erreur interne : 500, Chariow réessaiera (5 tentatives),
 *   et la livraison est marquée « failed » pour permettre le rejeu.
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

  // 3) Idempotence : une livraison déjà vue ne retrigger rien.
  if (deliveryId) {
    const { data: seen } = await admin
      .from('chariow_pulse_deliveries')
      .select('delivery_id, status')
      .eq('delivery_id', deliveryId)
      .maybeSingle();
    if (seen) {
      return json({ ok: true, deduplicated: true }, 200);
    }
    const { error: insertError } = await admin.from('chariow_pulse_deliveries').insert({
      delivery_id: deliveryId,
      pulse_id: pulseId,
      event,
      sale_id: saleId,
      license_key: licenseKey,
      status: 'processing',
      payload: payload as unknown as Record<string, unknown>,
    });
    if (insertError) {
      // Course entre deux retries simultanés : l'autre livraison traite.
      if ((insertError as { code?: string }).code === '23505') {
        return json({ ok: true, deduplicated: true }, 200);
      }
      console.error('Pulse delivery insert failed', insertError.message);
      return json({ error: 'DELIVERY_LOG_FAILED' }, 500);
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
      await activateSubscriptionFromChariow({
        admin,
        businessId: business.id,
        ownerId: business.owner_id,
        plan,
        saleId: sale.id,
        licenseKey,
        customerId: asString(payload.customer?.id),
        productId: asString(payload.product?.id) ?? plan.chariow_product_id,
        amount: typeof sale.amount?.value === 'number' ? sale.amount.value : plan.price,
        currency: sale.amount?.currency ?? plan.currency,
        paidAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
        source: 'pulse',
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
    console.error('Pulse processing failed', event, (error as Error).message);
    await markDelivered('failed', (error as Error).message?.slice(0, 500));
    // 500 -> Chariow réessaiera la même livraison (signature inchangée).
    return json({ error: 'PROCESSING_FAILED' }, 500);
  }
});
