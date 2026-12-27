import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { json, preflight } from '../_shared/cors.ts';
import { createAdminClient } from '../_shared/chariow.ts';

/**
 * Activation immédiate du compte à l'inscription.
 *
 * Mozice n'exige plus de confirmation par e-mail : dès que l'utilisateur
 * s'inscrit, cette fonction confirme son adresse e-mail côté serveur
 * (auth.admin.updateUserById avec email_confirm: true), ce qui rend le
 * compte utilisable sans aucun clic dans un e-mail. La connexion,
 * l'inscription et les mots de passe oubliés restent inchangés.
 *
 * Sécurité : seuls les jetons frais correspondant à l'utilisateur inscrit
 * sont acceptés (getUser sur le JWT de l'appelant), et l'activation ne
 * concerne que le compte de l'appelant.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const admin = createAdminClient();
  if (!supabaseUrl || !anonKey || !admin) {
    return json({ error: 'SERVER_MISCONFIGURED', message: 'Configuration serveur incomplète.' }, 500);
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

  // Compte déjà confirmé : rien à faire.
  if (user.email_confirmed_at) {
    return json({ activated: true, alreadyConfirmed: true });
  }

  const { error } = await admin.auth.admin.updateUserById(user.id, { email_confirm: true });
  if (error) {
    return json({ error: 'ACTIVATION_FAILED', message: error.message }, 500);
  }
  return json({ activated: true });
});
