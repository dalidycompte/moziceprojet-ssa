import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !serviceRoleKey || !publicKey) {
  console.error(
    'Variables requises : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et SUPABASE_ANON_KEY (ou SUPABASE_PUBLISHABLE_KEY). ' +
    'Le test utilise une clé service uniquement pour créer puis supprimer ses données temporaires.',
  );
  process.exit(2);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const publicClient = createClient(supabaseUrl, publicKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const testId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const email = `visibility-test-${testId}@example.invalid`;
const password = `Visibility-${randomUUID()}-Aa1!`;
const imageUrl = `https://example.invalid/visibility-test/${testId}.jpg`;

let userId;
let businessId;
let listingId;

async function must(operation, promise) {
  const { data, error } = await promise;
  if (error) throw new Error(`${operation}: ${error.message}`);
  return data;
}

async function selectOne(table, columns, filters) {
  let query = supabase.from(table).select(columns).limit(1);
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value);
  const rows = await must(`select ${table}`, query);
  return rows?.[0] ?? null;
}

async function assertPublicListing(expected, message) {
  const query = publicClient.from('public_listings').select('id, image_url').eq('id', listingId).limit(1);
  const rows = await must(`select public_listings (${message})`, query);
  const row = rows?.[0] ?? null;
  if (expected) {
    assert.ok(row, `${message}: l’annonce devrait être visible`);
    assert.equal(row.image_url, imageUrl, `${message}: la première photo devrait être exposée`);
  } else {
    assert.equal(row, null, `${message}: l’annonce ne devrait pas être visible`);
  }
}

try {
  const created = await must(
    'create test user',
    supabase.auth.admin.createUser({ email, password, email_confirm: true }),
  );
  userId = created.user.id;

  const business = await must(
    'create test business',
    supabase
      .from('businesses')
      .insert({ owner_id: userId, name: `Visibility test ${testId}`, account_type: 'hotel' })
      .select('id')
      .single(),
  );
  businessId = business.id;

  const subscription = await selectOne('subscriptions', 'id', { business_id: businessId });
  assert.ok(subscription, 'Un abonnement d’essai devrait être créé automatiquement');

  const listing = await must(
    'create test listing',
    supabase
      .from('listings')
      .insert({
        business_id: businessId,
        owner_id: userId,
        category: 'hotel',
        title: `Visibility test ${testId}`,
        status: 'published',
      })
      .select('id')
      .single(),
  );
  listingId = listing.id;

  await must(
    'create test image',
    supabase
      .from('listing_images')
      .insert({ listing_id: listingId, owner_id: userId, url: imageUrl, sort_order: 0 }),
  );

  await must(
    'suspend subscription',
    supabase.from('subscriptions').update({ status: 'suspended' }).eq('id', subscription.id),
  );
  await assertPublicListing(false, 'abonnement suspendu');

  await must(
    'reactivate subscription',
    supabase
      .from('subscriptions')
      .update({ status: 'active', expires_at: new Date(Date.now() + 86_400_000).toISOString() })
      .eq('id', subscription.id),
  );
  await assertPublicListing(true, 'abonnement réactivé');

  await must('hide listing', supabase.from('listings').update({ status: 'draft' }).eq('id', listingId));
  await assertPublicListing(false, 'annonce repassée en brouillon');

  await must('republish listing', supabase.from('listings').update({ status: 'published' }).eq('id', listingId));
  await assertPublicListing(true, 'annonce republiée');

  console.log('OK : visibilité de l’annonce et de sa première photo validée.');
} finally {
  if (businessId) await supabase.from('businesses').delete().eq('id', businessId);
  if (userId) await supabase.auth.admin.deleteUser(userId);
}
