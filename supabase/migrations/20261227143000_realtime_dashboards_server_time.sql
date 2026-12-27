-- Synchronisation temps réel des tableaux de bord + référence temporelle serveur.
-- Toutes les tables restent protégées par RLS : Supabase Realtime ne diffuse
-- a un client que les lignes que ses politiques RLS autorisent déjà.
-- Les horodatages sont stockés en timestamptz (UTC en base) puis convertis
-- dans le fuseau du pays de l'utilisateur lors de l'affichage.

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['businesses','profiles','listings','subscriptions','payments','notifications','conversations','listing_events','reviews'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;

-- Référence temporelle serveur centralisée, lisible par le client (anon inclus)
-- pour calculer le décalage entre l'horloge de l'appareil et le serveur.
CREATE OR REPLACE FUNCTION public.server_now()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT now();
$$;

GRANT EXECUTE ON FUNCTION public.server_now() TO anon, authenticated;

COMMENT ON FUNCTION public.server_now() IS 'Heure serveur PostgreSQL (UTC) : source fiable indépendante de l''horloge de l''appareil.';
