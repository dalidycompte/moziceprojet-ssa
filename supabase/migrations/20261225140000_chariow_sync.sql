-- ============================================================
-- Mozice x Chariow : traçabilité des ventes et idempotence Pulse
-- ============================================================
-- Migration additive uniquement : aucune colonne ni ligne supprimée.
-- Les Edge Functions (chariow-checkout, chariow-webhook, chariow-verify)
-- utilisent ces colonnes pour synchroniser les paiements Chariow avec
-- les abonnements Mozice sans jamais créer de doublon.

-- ------------------------------------------------------------
-- payments : identifiants Chariow (vente + transaction)
-- ------------------------------------------------------------
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS chariow_sale_id text,
  ADD COLUMN IF NOT EXISTS chariow_transaction_id text,
  ADD COLUMN IF NOT EXISTS chariow_license_key text;

COMMENT ON COLUMN public.payments.chariow_sale_id IS 'Identifiant de la vente Chariow (sal_...). Unique par vente réussie.';
COMMENT ON COLUMN public.payments.chariow_transaction_id IS 'Identifiant de transaction renvoyé par la passerelle Chariow.';
COMMENT ON COLUMN public.payments.chariow_license_key IS 'Clé de licence Chariow associée à ce paiement, si elle est connue.';

-- Une même vente Chariow ne doit produire qu'un seul paiement réussi.
CREATE UNIQUE INDEX IF NOT EXISTS payments_chariow_sale_uidx
  ON public.payments (chariow_sale_id)
  WHERE chariow_sale_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS payments_chariow_license_idx
  ON public.payments (chariow_license_key)
  WHERE chariow_license_key IS NOT NULL;

-- ------------------------------------------------------------
-- user_licenses : identifiants Chariow
-- ------------------------------------------------------------
ALTER TABLE public.user_licenses
  ADD COLUMN IF NOT EXISTS chariow_license_id text,
  ADD COLUMN IF NOT EXISTS chariow_customer_id text,
  ADD COLUMN IF NOT EXISTS chariow_product_id text;

COMMENT ON COLUMN public.user_licenses.chariow_license_id IS 'Identifiant de la licence chez Chariow (lic_...).';
COMMENT ON COLUMN public.user_licenses.chariow_customer_id IS 'Identifiant du client Chariow (cus_...).';
COMMENT ON COLUMN public.user_licenses.chariow_product_id IS 'Identifiant du produit Chariow (prd_...) ayant émis cette licence.';

CREATE INDEX IF NOT EXISTS user_licenses_chariow_product_idx
  ON public.user_licenses (chariow_product_id)
  WHERE chariow_product_id IS NOT NULL;

-- ------------------------------------------------------------
-- chariow_pulse_deliveries : idempotence des webhooks Pulse
-- ------------------------------------------------------------
-- Chaque livraison Pulse porte un en-tête x-pulse-delivery-id stable
-- d'un essai à l'autre. Nous l'enregistrons avant tout traitement :
-- une seconde livraison avec le même identifiant est ignorée (200).
CREATE TABLE IF NOT EXISTS public.chariow_pulse_deliveries (
  delivery_id text PRIMARY KEY,
  pulse_id text,
  event text NOT NULL,
  sale_id text,
  license_key text,
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'processed', 'ignored', 'failed')),
  payload jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

COMMENT ON TABLE public.chariow_pulse_deliveries IS 'Journal des livraisons Pulse Chariow reçues (idempotence sur x-pulse-delivery-id).';

CREATE INDEX IF NOT EXISTS chariow_pulse_deliveries_sale_idx
  ON public.chariow_pulse_deliveries (sale_id)
  WHERE sale_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS chariow_pulse_deliveries_created_idx
  ON public.chariow_pulse_deliveries (created_at DESC);

ALTER TABLE public.chariow_pulse_deliveries ENABLE ROW LEVEL SECURITY;

-- Aucun accès public : seule la clé service_role (Edge Functions) écrit.
-- Les administrateurs peuvent consulter le journal depuis le back-office.
DROP POLICY IF EXISTS "Admins read pulse deliveries" ON public.chariow_pulse_deliveries;
CREATE POLICY "Admins read pulse deliveries" ON public.chariow_pulse_deliveries
  FOR SELECT TO authenticated USING (public.is_admin());
