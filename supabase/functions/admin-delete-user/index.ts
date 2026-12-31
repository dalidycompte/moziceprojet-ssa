import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

/**
 * Suppression définitive d'un compte utilisateur par un administrateur.
 *
 * Sécurité :
 * - seul un administrateur connecté (rôle vérifié en base) peut appeler
 *   cette fonction ;
 * - un administrateur ne peut pas supprimer son propre compte ;
 * - la suppression passe par auth.admin.deleteUser (clé service, côté
 *   serveur uniquement) : le profil et toutes les données liées en cascade
 *   (établissements, annonces, abonnements, favoris, messages…) sont
 *   supprimés définitivement, sans retour possible.
 *
 * Fichier autonome (aucun import relatif) pour pouvoir être déployé tel quel.
 */
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function createAdminClient() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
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

  let body: { user_id?: unknown };
  try {
    body = (await req.json()) as { user_id?: unknown };
  } catch {
    return json({ error: 'BAD_REQUEST', message: 'Corps de requête invalide.' }, 400);
  }
  const targetId = typeof body.user_id === 'string' ? body.user_id.trim() : '';
  if (!targetId) {
    return json({ error: 'BAD_REQUEST', message: 'Identifiant utilisateur requis.' }, 400);
  }

  // Vérifie que l'appelant est bien un administrateur connecté.
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await userClient.auth.getUser();
  if (callerError || !callerData.user) {
    return json({ error: 'UNAUTHORIZED', message: 'Session invalide.' }, 401);
  }
  const caller = callerData.user;

  if (caller.id === targetId) {
    return json({ error: 'FORBIDDEN', message: 'Vous ne pouvez pas supprimer votre propre compte administrateur.' }, 403);
  }

  const { data: callerProfile, error: profileError } = await admin
    .from('profiles')
    .select('role')
    .eq('id', caller.id)
    .maybeSingle();
  if (profileError || !callerProfile || callerProfile.role !== 'admin') {
    return json({ error: 'FORBIDDEN', message: 'Seul un administrateur peut supprimer définitivement un compte.' }, 403);
  }

  // Le compte cible ne doit pas être un autre administrateur.
  const { data: targetProfile } = await admin
    .from('profiles')
    .select('role, email')
    .eq('id', targetId)
    .maybeSingle();
  if (targetProfile?.role === 'admin') {
    return json({ error: 'FORBIDDEN', message: 'Un compte administrateur ne peut pas être supprimé depuis cette page.' }, 403);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
  if (deleteError) {
    return json({ error: 'DELETE_FAILED', message: deleteError.message }, 500);
  }

  return json({ deleted: true, user_id: targetId });
});
