-- Suppression de la confirmation e-mail à l'inscription.
--
-- Le réglage « Confirm email » du projet Supabase est encore actif : sans
-- session immédiate, la connexion est bloquée (« Email not confirmed »).
-- Pour garantir l'accès direct à l'espace personnel dès l'inscription,
-- chaque nouvel utilisateur est confirmé automatiquement dès la création
-- de son compte auth.users. La connexion, les mots de passe oubliés et les
-- abonnements sont inchangés.
--
-- À terme, désactiver « Confirm email » dans le tableau de bord Supabase
-- (Authentication > Providers > Email) rend ce déclencheur superflu mais
-- sans danger : il ne fait que poser la même confirmation, déjà effective.

CREATE OR REPLACE FUNCTION public.auto_confirm_signup_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = auth, public AS $$
BEGIN
  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, now()),
      updated_at = now()
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auto_confirm_signup_email_trigger ON auth.users;
CREATE TRIGGER auto_confirm_signup_email_trigger
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_signup_email();

-- Les comptes créés avant cette migration et jamais confirmés le sont
-- également, pour que leurs propriétaires puissent se connecter.
UPDATE auth.users
SET email_confirmed_at = now(), updated_at = now()
WHERE email_confirmed_at IS NULL;
