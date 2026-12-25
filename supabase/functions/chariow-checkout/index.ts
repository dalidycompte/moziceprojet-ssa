import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { json, preflight } from '../_shared/cors.ts';
import {
  createAdminClient,
  createChariowCheckout,
  getChariowApiKey,
} from '../_shared/chariow.ts';

/**
 * Crée une session de paiement Chariow pour une formule Mozice.
 *
 * Flux officiel Chariow :
 * 1. POST https://api.chariow.com/v1/checkout (serveur uniquement,
 *    clé `sk_...` en variable d'environnement, jamais côté navigateur) ;
 * 2. la réponse contient `step` :
 *    - `payment`            -> on renvoie `checkout_url` à ouvrir telle quelle ;
 *    - `completed`          -> vente gratuite/à 0 € déjà terminée ;
 *    - `already_purchased`  -> le client possède déjà le produit ;
 * 3. l'activation de l'abonnement n'a lieu que plus tard, sur le webhook
 *    Pulse signé (`successful.sale`) ou via `chariow-verify`.
 *
 * Les identifiants Mozice (utilisateur, établissement, formule) sont
 * transmis dans `custom_metadata` : Chariow les inclut dans les payloads
 * Pulse, ce qui permet au webhook de retrouver le compte à activer.
 */

interface CheckoutBody {
  planId?: string;
  businessId?: string;
  phoneNumber?: string;
  phoneCountryCode?: string;
  firstName?: string;
  lastName?: string;
}

function digitsOnly(value: string): string {
  return value.replace(/[^\d]/g, '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const admin = createAdminClient();
  if (!supabaseUrl || !anonKey || !admin) {
    return json({ error: 'SERVER_MISCONFIGURED', message: 'Configuration serveur incomplète.' }, 500);
  }

  // --- Authentification de l'utilisateur connecté ---------------------
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json({ error: 'UNAUTHORIZED', message: 'Authentification requise.' }, 401);
  }
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json({ error: 'UNAUTHORIZED', message: 'Session invalide.' }, 401);
  }
  const user = userData.user;

  // --- Paramètres ------------------------------------------------------
  let payload: CheckoutBody;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'INVALID_BODY', message: 'Corps de requête invalide.' }, 400);
  }
  const planId = payload.planId;
  const businessId = payload.businessId;
  if (!planId || !businessId) {
    return json({ error: 'MISSING_PARAMS', message: 'Plan et établissement requis.' }, 400);
  }
  if (!user.email) {
    return json({ error: 'MISSING_EMAIL', message: 'E-mail du compte introuvable.' }, 400);
  }
  if (!getChariowApiKey()) {
    return json(
      {
        error: 'CHARIOW_NOT_CONFIGURED',
        message:
          "Le paiement Chariow n'est pas encore configuré. Ajoutez CHARIOW_API_KEY dans les secrets Supabase (Edge Functions), puis l'identifiant du produit Chariow sur chaque formule.",
      },
      503,
    );
  }

  // --- Vérifications métier --------------------------------------------
  const { data: business } = await admin
    .from('businesses')
    .select('id, owner_id, name, account_type, phone, whatsapp')
    .eq('id', businessId)
    .maybeSingle();
  if (!business) {
    return json({ error: 'BUSINESS_NOT_FOUND', message: 'Établissement introuvable.' }, 404);
  }
  if (business.owner_id !== user.id) {
    return json({ error: 'FORBIDDEN', message: "Vous n'êtes pas propriétaire de cet établissement." }, 403);
  }

  const { data: plan } = await admin
    .from('subscription_plans')
    .select('id, name, account_type, billing_period, price, currency, is_active, chariow_product_id')
    .eq('id', planId)
    .maybeSingle();
  if (!plan) {
    return json({ error: 'PLAN_NOT_FOUND', message: 'Formule introuvable.' }, 404);
  }
  if (!plan.is_active) {
    return json({ error: 'PLAN_INACTIVE', message: "Cette formule n'est plus disponible." }, 409);
  }
  if (plan.account_type !== business.account_type) {
    return json({ error: 'PLAN_MISMATCH', message: 'Cette formule ne correspond pas à votre activité.' }, 409);
  }
  if (!plan.chariow_product_id) {
    return json(
      {
        error: 'PLAN_NOT_LINKED',
        message:
          "Cette formule n'est pas encore reliée à un produit Chariow. Renseignez son identifiant produit dans Administration > Abonnements.",
      },
      503,
    );
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('first_name, last_name, phone')
    .eq('id', user.id)
    .maybeSingle();

  const firstName = (payload.firstName ?? profile?.first_name ?? '').trim() || 'Client';
  const lastName = (payload.lastName ?? profile?.last_name ?? '').trim() || 'Mozice';
  const rawPhone = payload.phoneNumber ?? profile?.phone ?? business.whatsapp ?? business.phone ?? '';
  const phoneNumber = digitsOnly(String(rawPhone));
  const phoneCountryCode = (payload.phoneCountryCode ?? 'CG').toUpperCase();
  if (!phoneNumber) {
    return json(
      {
        error: 'MISSING_PHONE',
        message:
          'Numéro de téléphone requis pour le paiement. Renseignez le téléphone de votre profil, puis réessayez.',
      },
      400,
    );
  }

  // URL de retour après paiement (page Abonnement, jeton lu côté client).
  const origin = req.headers.get('origin') ?? Deno.env.get('MOZICE_APP_URL') ?? '';
  const redirectUrl = origin
    ? `${origin.replace(/\/$/, '')}/pro/subscription?payment=chariow&status=return`
    : undefined;

  // --- Appel API Chariow (serveur uniquement) --------------------------
  let result;
  try {
    result = await createChariowCheckout({
      productId: plan.chariow_product_id,
      email: user.email,
      firstName: firstName.slice(0, 50),
      lastName: lastName.slice(0, 50),
      phoneNumber,
      phoneCountryCode,
      redirectUrl,
      paymentCurrency: plan.currency || undefined,
      metadata: {
        mozice_user_id: user.id,
        mozice_business_id: business.id,
        mozice_plan_id: plan.id,
        mozice_billing_period: String(plan.billing_period),
        source: 'mozice_pro_subscription',
      },
    });
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    console.error('Chariow checkout failed', status, (error as Error).message);
    if (status === 429) {
      return json(
        { error: 'CHARIOW_RATE_LIMITED', message: 'Trop de demandes de paiement. Réessayez dans un instant.' },
        429,
      );
    }
    if (status === 404) {
      return json(
        {
          error: 'CHARIOW_PRODUCT_NOT_FOUND',
          message: 'Produit Chariow introuvable ou non publié. Vérifiez l’identifiant produit de cette formule.',
        },
        502,
      );
    }
    if (status === 401 || status === 403) {
      return json(
        {
          error: 'CHARIOW_UNAUTHORIZED',
          message: 'Clé API Chariow invalide ou scope checkout.write manquant. Vérifiez les secrets Supabase.',
        },
        502,
      );
    }
    return json(
      { error: 'CHARIOW_CHECKOUT_FAILED', message: "Le service de paiement n'a pas pu démarrer. Réessayez dans quelques instants." },
      502,
    );
  }

  // --- Enregistrement de la tentative (sans activer quoi que ce soit) --
  if (result.purchase?.id) {
    await admin.from('payments').insert({
      business_id: business.id,
      owner_id: user.id,
      plan_id: plan.id,
      amount: result.purchase.amount?.value ?? plan.price,
      currency: result.purchase.amount?.currency ?? plan.currency,
      status: result.step === 'completed' ? 'succeeded' : 'pending',
      provider: 'chariow',
      reference: result.purchase.id,
      chariow_sale_id: result.purchase.id,
      chariow_transaction_id: result.transactionId,
      paid_at: result.step === 'completed' ? new Date().toISOString() : null,
    });
  }

  await admin.from('admin_logs').insert({
    admin_id: user.id,
    action: 'chariow.checkout_created',
    target_type: 'subscription_plan',
    target_id: plan.id,
    details: {
      business_id: business.id,
      step: result.step,
      sale_id: result.purchase?.id ?? null,
      transaction_id: result.transactionId,
      gateway: result.gateway,
    },
  });

  if (result.step === 'already_purchased') {
    return json({
      checkoutUrl: null,
      step: result.step,
      message: result.message ?? 'Vous possédez déjà ce produit. Vérifiez votre licence dans la section ci-dessus.',
      reference: result.purchase?.id ?? null,
      plan: { id: plan.id, name: plan.name, price: plan.price, currency: plan.currency },
    });
  }

  if (result.step === 'completed') {
    return json({
      checkoutUrl: null,
      step: result.step,
      message: 'Paiement confirmé : votre abonnement va être activé automatiquement.',
      reference: result.purchase?.id ?? null,
      plan: { id: plan.id, name: plan.name, price: plan.price, currency: plan.currency },
    });
  }

  if (!result.checkoutUrl) {
    return json(
      { error: 'CHARIOW_NO_CHECKOUT_URL', message: 'Chariow n’a pas renvoyé de lien de paiement. Réessayez.' },
      502,
    );
  }

  return json({
    // À ouvrir exactement telle quelle : elle contient le pré-remplissage
    // acheteur (pays/téléphone) préparé par Chariow.
    checkoutUrl: result.checkoutUrl,
    step: result.step,
    reference: result.purchase?.id ?? null,
    plan: { id: plan.id, name: plan.name, price: plan.price, currency: plan.currency },
  });
});
