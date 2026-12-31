-- Unicité du numéro de téléphone à l'inscription.
-- Un même numéro (comparé sur ses chiffres uniquement, indicatif pays inclus)
-- ne peut appartenir qu'à un seul compte. Quand le compte est supprimé
-- définitivement par l'administrateur, sa ligne profiles disparaît en cascade
-- (profiles.id REFERENCES auth.users ON DELETE CASCADE) : le numéro redevient
-- libre et peut être réutilisé pour une nouvelle inscription.
-- Les numéros vides ou sans aucun chiffre restent autorisés (plusieurs NULL /
-- chaînes vides possibles) afin de ne pas bloquer les profils anciens incomplets.

-- 1) Normalisation des numéros existants : espaces, points, tirets et
--    parenthèses retirés ; un « + » initial est conservé. Aucune ligne
--    n'est supprimée ni modifiée au-delà de son format d'affichage.
UPDATE public.profiles
SET phone = CASE
  WHEN phone IS NULL THEN NULL
  WHEN btrim(regexp_replace(phone, '[^0-9]', '', 'g')) = '' THEN NULL
  ELSE (CASE WHEN left(btrim(phone), 1) = '+' THEN '+' ELSE '' END)
       || regexp_replace(phone, '[^0-9]', '', 'g')
END
WHERE phone IS NOT NULL
  AND phone <> (CASE
    WHEN btrim(regexp_replace(phone, '[^0-9]', '', 'g')) = '' THEN ''
    ELSE (CASE WHEN left(btrim(phone), 1) = '+' THEN '+' ELSE '' END)
         || regexp_replace(phone, '[^0-9]', '', 'g')
  END);

-- 2) Index unique partiel sur le numéro normalisé (chiffres uniquement).
--    Il rejette en base toute inscription ou modification qui créerait un
--    doublon, même en cas de formats différents (+242 06..., 24206..., etc.).
CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_digits_unique
  ON public.profiles ((regexp_replace(phone, '[^0-9]', '', 'g')))
  WHERE phone IS NOT NULL AND regexp_replace(phone, '[^0-9]', '', 'g') <> '';
