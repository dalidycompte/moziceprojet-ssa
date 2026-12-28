import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

/**
 * Intégration serveur Mozice x Chariow.
 *
 * Règles de sécurité appliquées partout dans ce module :
 * - la clé API Chariow (sk_...) et le secret de signature Pulse (whsec_...)
 *   ne vivent que dans les variables d'environnement des Edge Functions ;
 * - l'API Chariow n'est jamais appelée depuis le navigateur ;
 * - un abonnement n'est activé qu'après confirmation Chariow vérifiable
 *   (webhook Pulse signé, ou validation serveur d'une licence) ;
 * - chaque vente Chariow ne peut produire qu'un seul paiement Mozice
 *   (contrainte unique sur payments.chariow_sale_id).
 */

export const CHARIOW_API_BASE = 'https://api.chariow.com/v1';

/** Chariow attend l'identifiant prd_..., pas l'URL publique du produit. */
export function normalizeChariowProductId(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/(?:^|\/)(prd_[A-Za-z0-9_-]+)(?:[/?#]|$)/);
  return match?.[1] ?? trimmed;
}

function readEnvCaseInsensitive(target: string): string | null {
  const env = Deno.env.toObject();
  const direct = env[target]?.trim();
  if (direct) return direct;
  const key = Object.keys(env).find((name) => name.toLowerCase() === target.toLowerCase());
  const value = key ? env[key]?.trim() : '';
  return value ? value : null;
}

export function getChariowApiKey(): string | null {
  return readEnvCaseInsensitive('CHARIOW_API_KEY');
}

export function getPulseSecret(): string | null {
  return readEnvCaseInsensitive('CHARIOW_PULSE_SECRET');
}

export function createAdminClient() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) diff |= bufA[i] ^ bufB[i];
  return diff === 0;
}

/**
 * Vérifie la signature Pulse : HMAC-SHA256 du corps brut avec le secret
 * propre au Pulse. Le corps ne doit JAMAIS être re-sérialisé avant ce
 * calcul (les barres obliques échappées et les \uXXXX comptent).
 */
export async function verifyPulseSignature(
  rawBody: string,
  received: string | null,
  secret: string,
): Promise<boolean> {
  if (!received || !received.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const digest = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return timingSafeEqual(received, `sha256=${digest}`);
}

export interface ChariowMoney {
  value?: number;
  formatted?: string;
  short?: string;
  currency?: string;
}

export interface ChariowSale {
  id?: string;
  status?: string;
  amount?: ChariowMoney;
  original_amount?: ChariowMoney;
  completed_at?: string | null;
  created_at?: string;
  custom_metadata?: Record<string, string> | null;
  [key: string]: unknown;
}

export interface ChariowCustomer {
  id?: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  country?: string;
  [key: string]: unknown;
}

export interface ChariowProductRef {
  id?: string;
  name?: string;
  url?: string;
  [key: string]: unknown;
}

export interface ChariowLicenseRef {
  id?: string;
  key?: string;
  status?: string;
  expires_at?: string | null;
  activated_at?: string | null;
  expired_at?: string | null;
  revoked_at?: string | null;
  [key: string]: unknown;
}

export interface MozicePlan {
  id: string;
  name: string;
  account_type: string;
  billing_period: string;
  price: number;
  currency: string;
  chariow_product_id: string | null;
}

export function addBillingPeriod(from: Date, billingPeriod: string): Date {
  const next = new Date(from);
  if (billingPeriod === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

async function chariowFetch(path: string, init: RequestInit): Promise<Response> {
  const apiKey = getChariowApiKey();
  if (!apiKey) throw new Error('CHARIOW_NOT_CONFIGURED');
  return fetch(`${CHARIOW_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

export interface CheckoutInput {
  productId: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  phoneCountryCode: string;
  redirectUrl?: string;
  paymentCurrency?: string;
  metadata: Record<string, string>;
}

export interface CheckoutResult {
  step: 'payment' | 'completed' | 'already_purchased' | string;
  message: string | null;
  purchase: ChariowSale | null;
  checkoutUrl: string | null;
  transactionId: string | null;
  gateway: string | null;
}

/** POST /v1/checkout — crée une session de paiement hébergée Chariow. */
export async function createChariowCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const body: Record<string, unknown> = {
    product_id: normalizeChariowProductId(input.productId),
    email: input.email,
    first_name: input.firstName,
    last_name: input.lastName,
    phone: { number: input.phoneNumber, country_code: input.phoneCountryCode },
    custom_metadata: input.metadata,
  };
  if (input.redirectUrl) body.redirect_url = input.redirectUrl;
  if (input.paymentCurrency) body.payment_currency = input.paymentCurrency;

  const response = await chariowFetch('/checkout', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const json = (await response.json().catch(() => ({}))) as {
    data?: {
      step?: string;
      message?: string | null;
      purchase?: ChariowSale | null;
      payment?: { checkout_url?: string | null; transaction_id?: string | null; gateway?: string | null };
    };
    message?: string;
  };

  if (!response.ok) {
    const err = new Error(json.message ?? 'Chariow checkout failed') as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const data = json.data ?? {};
  return {
    step: data.step ?? 'payment',
    message: data.message ?? null,
    purchase: data.purchase ?? null,
    checkoutUrl: data.payment?.checkout_url ?? null,
    transactionId: data.payment?.transaction_id ?? null,
    gateway: data.payment?.gateway ?? null,
  };
}

export interface LicenseInfo {
  id?: string;
  status?: string;
  is_active?: boolean;
  is_expired?: boolean;
  expires_at?: string | null;
  activated_at?: string | null;
  customer?: ChariowCustomer;
  product?: ChariowProductRef & { type?: string };
  license?: { key?: string; masked_key?: string };
  [key: string]: unknown;
}

/** GET /v1/licenses/{licenseKey} — lecture authentifiée côté serveur. */
export async function getChariowLicense(licenseKey: string): Promise<LicenseInfo> {
  const response = await chariowFetch(`/licenses/${encodeURIComponent(licenseKey)}`, {
    method: 'GET',
  });
  const json = (await response.json().catch(() => ({}))) as {
    data?: LicenseInfo;
    message?: string;
  };
  if (!response.ok) {
    const err = new Error(json.message ?? 'Chariow license lookup failed') as Error & { status?: number };
    err.status = response.status;
    throw err;
  }
  return json.data ?? {};
}

export interface ActivationResult {
  plan: MozicePlan;
  subscriptionId: string | null;
  expiresAt: Date;
  paymentCreated: boolean;
  licenseKey: string | null;
}

/**
 * Active (ou renouvelle) l'abonnement Mozice d'un établissement après
 * confirmation Chariow. Idempotent côté paiement : si la vente Chariow
 * est déjà enregistrée, aucun second paiement n'est créé.
 */
export async function activateSubscriptionFromChariow(args: {
  admin: AdminClient;
  businessId: string;
  ownerId: string;
  plan: MozicePlan;
  saleId?: string | null;
  transactionId?: string | null;
  licenseKey?: string | null;
  licenseId?: string | null;
  customerId?: string | null;
  productId?: string | null;
  amount?: number | null;
  currency?: string | null;
  paidAt?: Date;
  expiresAt?: Date | null;
  source: 'pulse' | 'license_verify';
}): Promise<ActivationResult> {
  const { admin, businessId, ownerId, plan } = args;
  const now = args.paidAt ?? new Date();

  // Fenêtre d'abonnement : on repart de la fin actuelle si elle est dans
  // le futur (renouvellement anticipé), sinon de la date du paiement.
  const { data: current } = await admin
    .from('subscriptions')
    .select('id, expires_at, status')
    .eq('business_id', businessId)
    .order('expires_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentExpiry = current?.expires_at ? new Date(current.expires_at as string) : null;
  const base = currentExpiry && currentExpiry > now ? currentExpiry : now;
  const expiresAt = args.expiresAt && !Number.isNaN(args.expiresAt.getTime())
    ? args.expiresAt
    : addBillingPeriod(base, plan.billing_period);

  let subscriptionId: string | null = current?.id ?? null;
  if (subscriptionId) {
    const { error } = await admin
      .from('subscriptions')
      .update({
        plan_id: plan.id,
        status: 'active',
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq('id', subscriptionId);
    if (error) throw new Error(`SUBSCRIPTION_UPDATE_FAILED: ${error.message}`);
  } else {
    const { data: created, error } = await admin
      .from('subscriptions')
      .insert({
        business_id: businessId,
        owner_id: ownerId,
        plan_id: plan.id,
        status: 'active',
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`SUBSCRIPTION_CREATE_FAILED: ${error.message}`);
    subscriptionId = created?.id ?? null;
  }

  // Licence liée à la vente (clé réelle émise par Chariow).
  if (args.licenseKey) {
    const licensePayload = {
      business_id: businessId,
      owner_id: ownerId,
      license_key: args.licenseKey,
      plan_id: plan.id,
      status: 'active',
      expires_at: expiresAt.toISOString(),
      validated_at: now.toISOString(),
      chariow_license_id: args.licenseId ?? null,
      chariow_customer_id: args.customerId ?? null,
      chariow_product_id: args.productId ?? plan.chariow_product_id,
    };
    const { data: existingLicense } = await admin
      .from('user_licenses')
      .select('id')
      .eq('license_key', args.licenseKey)
      .maybeSingle();
    if (existingLicense) {
      await admin.from('user_licenses').update(licensePayload).eq('id', existingLicense.id);
    } else {
      await admin.from('user_licenses').insert(licensePayload);
    }
  }

  // Paiement : une vente Chariow = au plus un paiement Mozice.
  let paymentCreated = false;
  if (args.saleId) {
    const { data: existingPayment } = await admin
      .from('payments')
      .select('id')
      .eq('chariow_sale_id', args.saleId)
      .maybeSingle();
    if (!existingPayment) {
      const { error } = await admin.from('payments').insert({
        business_id: businessId,
        owner_id: ownerId,
        subscription_id: subscriptionId,
        plan_id: plan.id,
        amount: args.amount ?? plan.price,
        currency: args.currency ?? plan.currency,
        status: 'succeeded',
        provider: 'chariow',
        reference: args.saleId,
        chariow_sale_id: args.saleId,
        chariow_transaction_id: args.transactionId ?? null,
        chariow_license_key: args.licenseKey ?? null,
        paid_at: now.toISOString(),
      });
      if (error) throw new Error(`PAYMENT_CREATE_FAILED: ${error.message}`);
      paymentCreated = true;
    }
  } else {
    const { error } = await admin.from('payments').insert({
      business_id: businessId,
      owner_id: ownerId,
      subscription_id: subscriptionId,
      plan_id: plan.id,
      amount: args.amount ?? plan.price,
      currency: args.currency ?? plan.currency,
      status: 'succeeded',
      provider: 'chariow',
      reference: args.licenseKey ?? args.transactionId ?? null,
      chariow_transaction_id: args.transactionId ?? null,
      chariow_license_key: args.licenseKey ?? null,
      paid_at: now.toISOString(),
    });
    if (error) throw new Error(`PAYMENT_CREATE_FAILED: ${error.message}`);
    paymentCreated = true;
  }

  await admin.from('notifications').insert({
    user_id: ownerId,
    title: 'Abonnement activé',
    body: `Votre abonnement ${plan.name} est actif jusqu'au ${expiresAt.toLocaleDateString('fr-FR')}. Vos annonces sont de nouveau visibles publiquement.`,
    type: 'subscription',
    link: '/pro/subscription',
  });

  await admin.from('admin_logs').insert({
    admin_id: ownerId,
    action: args.source === 'pulse' ? 'chariow.sale_activated' : 'chariow.license_validated',
    target_type: 'business',
    target_id: businessId,
    details: {
      plan_id: plan.id,
      sale_id: args.saleId ?? null,
      // La clé de licence reste dans user_licenses (accès propriétaire/admin),
      // jamais en clair dans les journaux d'administration.
      license_linked: args.licenseKey ? true : false,
      expires_at: expiresAt.toISOString(),
      source: args.source,
    },
  });

  return {
    plan,
    subscriptionId,
    expiresAt,
    paymentCreated,
    licenseKey: args.licenseKey ?? null,
  };
}

/**
 * Activation atomique côté PostgreSQL (fonction
 * `activate_subscription_atomically`, réservée à service_role) :
 * abonnement + licence + paiement dans une seule transaction, avec
 * verrou de ligne sur l'abonnement et index unique sur la vente.
 * Utilisée par le webhook Pulse : si la vente a déjà été traitée,
 * la fonction renvoie `already_processed` sans rien prolonger.
 */
export async function activateSubscriptionAtomically(args: {
  admin: AdminClient;
  businessId: string;
  ownerId: string;
  plan: MozicePlan;
  saleId?: string | null;
  licenseKey?: string | null;
  licenseId?: string | null;
  customerId?: string | null;
  productId?: string | null;
  amount?: number | null;
  currency?: string | null;
  paidAt?: Date;
  expiresAt?: Date | null;
}): Promise<{ status: 'activated' | 'already_processed'; expiresAt: string | null }> {
  const { data, error } = await args.admin.rpc('activate_subscription_atomically', {
    p_business_id: args.businessId,
    p_owner_id: args.ownerId,
    p_plan_id: args.plan.id,
    p_billing_period: args.plan.billing_period,
    p_sale_id: args.saleId ?? null,
    p_license_key: args.licenseKey ?? null,
    p_license_id: args.licenseId ?? null,
    p_customer_id: args.customerId ?? null,
    p_product_id: args.productId ?? args.plan.chariow_product_id,
    p_amount: args.amount ?? args.plan.price,
    p_currency: args.currency ?? args.plan.currency,
    p_paid_at: args.paidAt?.toISOString() ?? null,
    p_expires_at: args.expiresAt?.toISOString() ?? null,
  });
  if (error) throw new Error(`ATOMIC_ACTIVATION_FAILED: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as
    | { status?: string; expires_at?: string | null }
    | null;
  return {
    status: row?.status === 'already_processed' ? 'already_processed' : 'activated',
    expiresAt: row?.expires_at ?? null,
  };
}
