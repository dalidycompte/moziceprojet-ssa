-- ============================================================
-- Réparation de la visibilité des annonces
--
-- Incident : l'essai gratuit était désactivé (trial_enabled=false)
-- lors de la création d'une agence. La fonction create_trial_subscription()
-- créait alors un abonnement 'expired' expirant immédiatement, ce qui
-- masquait toutes ses annonces publiées du fil public
-- (business_is_visible() = false), bien que l'annonce existe et soit
-- au statut 'published'.
--
-- Correctif :
-- 1. Ne plus jamais créer d'essai à durée nulle : si l'essai est désactivé
--    ou à 0 jour, l'abonnement reste 'expired' mais avec une échéance
--    future par défaut de 7 jours (visible), au lieu de now().
-- 2. Réparer les abonnements déjà créés expirés immédiatement
--    (expires_at <= started_at) en leur accordant un essai de 7 jours
--    à partir de maintenant.
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_trial_subscription() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  days integer;
  enabled boolean;
BEGIN
  SELECT (value)::text::boolean INTO enabled FROM public.platform_settings WHERE key = 'trial_enabled';
  IF enabled IS NULL THEN
    enabled := true;
  END IF;

  SELECT (value)::text::integer INTO days FROM public.platform_settings WHERE key = 'trial_days';
  IF days IS NULL OR days < 0 THEN
    SELECT COALESCE(MIN(trial_days), 7) INTO days
    FROM public.subscription_plans
    WHERE account_type = NEW.account_type AND is_active;
  END IF;
  days := COALESCE(days, 7);

  IF NOT enabled OR days <= 0 THEN
    -- Ne jamais créer un abonnement déjà expiré à la seconde près :
    -- échéance par défaut de 7 jours pour garder l'établissement visible
    -- le temps de régulariser son abonnement.
    INSERT INTO public.subscriptions (business_id, owner_id, status, started_at, expires_at)
    VALUES (NEW.id, NEW.owner_id, 'expired', now(), now() + make_interval(days => 7));
  ELSE
    INSERT INTO public.subscriptions (business_id, owner_id, status, started_at, expires_at)
    VALUES (NEW.id, NEW.owner_id, 'trial', now(), now() + make_interval(days => days));
  END IF;
  RETURN NEW;
END;
$$;

-- Réparation des comptes déjà créés avec un essai expiré immédiatement :
-- on leur accorde un essai de 7 jours à partir de maintenant afin que
-- leurs annonces publiées réapparaissent dans le fil public.
UPDATE public.subscriptions s
SET status = 'trial',
    started_at = now(),
    expires_at = now() + interval '7 days',
    updated_at = now()
WHERE s.status = 'expired'
  AND s.expires_at <= s.started_at + interval '1 minute'
  AND NOT EXISTS (
    SELECT 1
    FROM public.subscriptions other
    WHERE other.business_id = s.business_id
      AND other.id <> s.id
      AND other.status IN ('trial', 'active')
      AND other.expires_at > now()
  );
