-- Mozice: country-aware profiles, listings and privacy-minimised visitor analytics.
CREATE TABLE IF NOT EXISTS public.countries (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z]{2}$'),
  name text NOT NULL,
  dialing_code text NOT NULL
);

INSERT INTO public.countries (code, name, dialing_code) VALUES
 ('DZ','Algérie','+213'),('AO','Angola','+244'),('BJ','Bénin','+229'),('BW','Botswana','+267'),
 ('BF','Burkina Faso','+226'),('BI','Burundi','+257'),('CM','Cameroun','+237'),('CV','Cap-Vert','+238'),
 ('CF','République centrafricaine','+236'),('KM','Comores','+269'),('CG','République du Congo','+242'),
 ('CD','République démocratique du Congo','+243'),('CI','Côte d’Ivoire','+225'),('DJ','Djibouti','+253'),
 ('EG','Égypte','+20'),('GQ','Guinée équatoriale','+240'),('ER','Érythrée','+291'),('SZ','Eswatini','+268'),
 ('ET','Éthiopie','+251'),('GA','Gabon','+241'),('GM','Gambie','+220'),('GH','Ghana','+233'),
 ('GN','Guinée','+224'),('GW','Guinée-Bissau','+245'),('KE','Kenya','+254'),('LS','Lesotho','+266'),
 ('LR','Libéria','+231'),('LY','Libye','+218'),('MG','Madagascar','+261'),('MW','Malawi','+265'),
 ('ML','Mali','+223'),('MR','Mauritanie','+222'),('MU','Maurice','+230'),('MA','Maroc','+212'),
 ('MZ','Mozambique','+258'),('NA','Namibie','+264'),('NE','Niger','+227'),('NG','Nigéria','+234'),
 ('RW','Rwanda','+250'),('ST','Sao Tomé-et-Principe','+239'),('SN','Sénégal','+221'),('SC','Seychelles','+248'),
 ('SL','Sierra Leone','+232'),('SO','Somalie','+252'),('ZA','Afrique du Sud','+27'),('SS','Soudan du Sud','+211'),
 ('SD','Soudan','+249'),('TZ','Tanzanie','+255'),('TG','Togo','+228'),('TN','Tunisie','+216'),
 ('UG','Ouganda','+256'),('ZM','Zambie','+260'),('ZW','Zimbabwe','+263')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, dialing_code = EXCLUDED.dialing_code;

ALTER TABLE public.cities ADD COLUMN IF NOT EXISTS country_code text;
UPDATE public.cities SET country_code = CASE
  WHEN country IN ('Sénégal') THEN 'SN'
  WHEN country IN ('Côte d''Ivoire','Côte d’Ivoire') THEN 'CI'
  WHEN country IN ('Cameroun') THEN 'CM'
  WHEN country IN ('Gabon') THEN 'GA'
  WHEN country IN ('RD Congo','République démocratique du Congo') THEN 'CD'
  ELSE 'CG' END
WHERE country_code IS NULL;
ALTER TABLE public.cities ALTER COLUMN country_code SET DEFAULT 'CG';
ALTER TABLE public.cities ALTER COLUMN country_code SET NOT NULL;
ALTER TABLE public.cities DROP CONSTRAINT IF EXISTS cities_name_key;
ALTER TABLE public.cities ADD CONSTRAINT cities_country_code_fkey FOREIGN KEY (country_code) REFERENCES public.countries(code);
CREATE UNIQUE INDEX IF NOT EXISTS cities_country_name_key ON public.cities(country_code, name);
CREATE INDEX IF NOT EXISTS cities_country_active_idx ON public.cities(country_code, is_active, name);
UPDATE public.cities SET country = CASE country_code
  WHEN 'CG' THEN 'Congo' WHEN 'SN' THEN 'Sénégal' WHEN 'CI' THEN 'Côte d''Ivoire'
  WHEN 'CM' THEN 'Cameroun' WHEN 'GA' THEN 'Gabon' WHEN 'CD' THEN 'RD Congo' ELSE country END;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'CG' REFERENCES public.countries(code);
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'CG' REFERENCES public.countries(code);
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'CG' REFERENCES public.countries(code);
UPDATE public.profiles p SET country_code = c.country_code FROM public.cities c WHERE p.city = c.name;
UPDATE public.businesses b SET country_code = c.country_code FROM public.cities c WHERE b.city = c.name;
UPDATE public.listings l SET country_code = c.country_code FROM public.cities c WHERE l.city = c.name;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone, role, first_name, last_name, username, city, account_type, country_code)
  VALUES (
    NEW.id, NEW.email, NEW.phone, 'user'::public.user_role,
    NEW.raw_user_meta_data->>'first_name', NEW.raw_user_meta_data->>'last_name',
    NEW.raw_user_meta_data->>'username', NEW.raw_user_meta_data->>'city',
    NULLIF(NEW.raw_user_meta_data->>'account_type', '')::public.account_type,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'country_code', ''), 'CG')
  );
  RETURN NEW;
END;
$$;

ALTER TABLE public.countries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public reads countries" ON public.countries;
CREATE POLICY "Public reads countries" ON public.countries FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins manage countries" ON public.countries;
CREATE POLICY "Admins manage countries" ON public.countries FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.visitor_country_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date date NOT NULL DEFAULT (timezone('UTC', now())::date),
  visitor_id uuid NOT NULL,
  country_code text NOT NULL REFERENCES public.countries(code),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_date, visitor_id)
);
CREATE INDEX IF NOT EXISTS visitor_country_events_date_country_idx ON public.visitor_country_events(event_date, country_code);
ALTER TABLE public.visitor_country_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read visitor country events" ON public.visitor_country_events;
CREATE POLICY "Admins read visitor country events" ON public.visitor_country_events FOR SELECT USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.record_visitor_country(p_country_code text, p_visitor_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_country_code IS NULL OR NOT EXISTS (SELECT 1 FROM public.countries WHERE code = upper(p_country_code)) THEN
    RETURN;
  END IF;
  INSERT INTO public.visitor_country_events (event_date, visitor_id, country_code, user_id)
  VALUES (timezone('UTC', now())::date, p_visitor_id, upper(p_country_code), auth.uid())
  ON CONFLICT (event_date, visitor_id) DO UPDATE
    SET country_code = EXCLUDED.country_code,
        user_id = COALESCE(EXCLUDED.user_id, public.visitor_country_events.user_id);
END;
$$;
REVOKE ALL ON FUNCTION public.record_visitor_country(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_visitor_country(text, uuid) TO anon, authenticated;

UPDATE public.platform_settings
SET value = to_jsonb('Mozice utilise le pays estimé à partir de l’adresse IP pour filtrer les annonces et établir des statistiques agrégées de fréquentation. Mozice ne conserve pas l’adresse IP; le pays peut être modifié dans l’application. La détection de pays utilise un service GeoIP externe.'::text), updated_at = now()
WHERE key = 'privacy';
