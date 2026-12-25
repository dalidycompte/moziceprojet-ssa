import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { json, preflight } from '../_shared/cors.ts';
import {
  activateSubscriptionFromChariow,
  createAdminClient,
  getChariowApiKey,
  getChariowLicense,
} from '../_shared/chariow.ts';

/**
 * Filet de sécurité manuel : l'utilisateur saisit la clé de licence
 * reçue après son paiement Chariow, le serveur la vérifie auprès de
 * l'API officielle (`GET /v1/licenses/{licenseKey}`, réponse enveloppée
 * dans `data` avec `is_active`, `is_expired`, `expires_at`, `product`,
 * `customer`) puis active l'abonnement correspondant.
 *
 * Contrôles avant toute activation :
 * - l'utilisateur connecté est propriétaire de l'établissement ;
 * - la licence est active et non expirée chez Chariow ;
 * - le produit Chariow de la licence correspond à une formule Mozice
 *   active (ou à la formule attendue pour cet établissement) ;
 * - l'e-mail du client Chariow correspond à celui du compte Mozice.
 *
 * Le flux principal reste le webhook Pulse (`successful.sale`), qui
 * active automatiquement sans que l'utilisateur ait à saisir sa clé.
 */

function addPeriod(from: Date, billingPeriod: string): Date {
  const next = new Date(from);
  if (billingPeriod === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else next.setMonth(next.getMonth() + 1);
  return next;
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
  if (!getChariowApiKey()) {
    return json(
      {
        error: 'CHARIOW_NOT_CONFIGURED',
        message: "La validation des licences Chariow n'est pas encore configurée côté serveur.",
      },
      503,
    );
  }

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

  let payload: { businessId?: string; licenseKey?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'INVALID_BODY', message: 'Corps de requête invalide.' }, 400);
  }
  const businessId = payload.businessId;
  const licenseKey = payload.licenseKey?.trim();
  if (!businessId || !licenseKey) {
    return json({ error: 'MISSING_PARAMS', message: 'Établissement et clé de licence requis.' }, 400);
  }

  const { data: business } = await admin
    .from('businesses')
    .select('id, owner_id, name, account_type')
    .eq('id', businessId)
    .maybeSingle();
  if (!business) {
    return json({ error: 'BUSINESS_NOT_FOUND', message: 'Établissement introuvable.' }, 404);
  }
  if (business.owner_id !== user.id) {
    return json({ error: 'FORBIDDEN', message: "Vous n'êtes pas propriétaire de cet établissement." }, 403);
  }

  // Une licence déjà rattachée à un autre établissement ne peut pas migrer.
  const { data: existingLicense } = await admin
    .from('user_licenses')
    .select('id, business_id, plan_id, status')
    .eq('license_key', licenseKey)
    .maybeSingle();
  if (existingLicense && existingLicense.business_id !== business.id) {
    return json(
      { error: 'LICENSE_ALREADY_BOUND', message: 'Cette licence est déjà rattachée à un autre établissement.' },
      409,
    );
  }

  // --- Vérification officielle chez Chariow -----------------------------
  let license;
  try {
    license = await getChariowLicense(licenseKey);
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    console.error('Chariow license lookup failed', status, (error as Error).message);
    if (status === 404) {
      return json({ error: 'LICENSE_NOT_FOUND', message: 'Licence introuvable chez Chariow. Vérifiez la clé saisie.' }, 402);
    }
    if (status === 401 || status === 403) {
      return json(
        { error: 'CHARIOW_UNAUTHORIZED', message: 'Clé API Chariow invalide ou scope licenses.read manquant.' },
        502,
      );
    }
    return json(
      { error: 'CHARIOW_UNREACHABLE', message: 'Service Chariow indisponible. Réessayez dans quelques instants.' },
      502,
    );
  }

  const isActive = license.is_active === true || license.status === 'active';
  const isExpired = license.is_expired === true || license.status === 'expired';
  if (!isActive || isExpired || license.status === 'revoked') {
    if (existingLicense) {
      await admin
        .from('user_licenses')
        .update({ status: isExpired ? 'expired' : 'invalid' })
        .eq('id', existingLicense.id);
    }
    return json(
      {
        error: 'LICENSE_INVALID',
        message: isExpired ? 'Cette licence a expiré.' : 'Licence invalide, expirée ou révoquée.',
      },
      402,
    );
  }

  // L'e-mail du client Chariow doit correspondre au compte Mozice.
  const customerEmail = license.customer?.email?.toLowerCase();
  if (customerEmail && user.email && customerEmail !== user.email.toLowerCase()) {
    return json(
      {
        error: 'LICENSE_EMAIL_MISMATCH',
        message: 'Cette licence appartient à un autre compte. Connectez-vous avec l’e-mail utilisé pour le paiement.',
      },
      403,
    );
  }

  // --- Retrouver la formule Mozice --------------------------------------
  const productId = license.product?.id ?? null;
  let plan = null;
  if (existingLicense?.plan_id) {
    const { data } = await admin
      .from('subscription_plans')
      .select('id, name, account_type, billing_period, price, currency, chariow_product_id')
      .eq('id', existingLicense.plan_id)
      .maybeSingle();
    plan = data;
  }
  if (!plan && productId) {
    const { data } = await admin
      .from('subscription_plans')
      .select('id, name, account_type, billing_period, price, currency, chariow_product_id')
      .eq('chariow_product_id', productId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    plan = data;
  }
  if (!plan) {
    return json(
      {
        error: 'PLAN_NOT_FOUND',
        message: 'Cette licence ne correspond à aucune formule Mozice active. Contactez le support.',
      },
      402,
    );
  }
  if (plan.account_type !== business.account_type) {
    return json(
      { error: 'PLAN_MISMATCH', message: 'Cette licence ne correspond pas à l’activité de votre établissement.' },
      409,
    );
  }

  const now = new Date();
  const licenseExpiry = license.expires_at ? new Date(license.expires_at) : null;
  const expiresAt =
    licenseExpiry && !Number.isNaN(licenseExpiry.getTime())
      ? licenseExpiry
      : addPeriod(now, plan.billing_period);

  const result = await activateSubscriptionFromChariow({
    admin,
    businessId: business.id,
    ownerId: user.id,
    plan,
    licenseKey,
    licenseId: typeof license.id === 'string' ? license.id : null,
    customerId: typeof license.customer?.id === 'string' ? license.customer.id : null,
    productId,
    amount: plan.price,
    currency: plan.currency,
    paidAt: now,
    expiresAt,
    source: 'license_verify',
  });

  return json({
    status: 'active',
    planName: plan.name,
    expiresAt: result.expiresAt.toISOString(),
    subscriptionId: result.subscriptionId,
  });
});
