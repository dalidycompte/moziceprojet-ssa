#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { AwsClient } from 'aws4fetch';

const SOURCE_BUCKETS = ['images', 'videos'];
const EXPECTED_SOURCE_PROJECT = 'quvckpanhylwkrjilkoi.supabase.co';
const EXPECTED_TARGET_BUCKET = 'mozice-pro-media';
const TARGET_BUCKET = process.env.R2_BUCKET_NAME || EXPECTED_TARGET_BUCKET;
const MANIFEST_PATH = process.env.MEDIA_MIGRATION_MANIFEST || '/tmp/mozice-r2-media-manifest.json';
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MODES = new Set(['--audit', '--copy', '--apply-refs']);
const mode = process.argv[2] || '--audit';

if (!MODES.has(mode)) {
  console.error('Usage: node scripts/migrate-supabase-media-to-r2.mjs [--audit|--copy|--apply-refs]');
  process.exit(2);
}
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the server-side shell; never use VITE_ for secrets.');
  process.exit(2);
}
let parsedSupabaseUrl;
try { parsedSupabaseUrl = new URL(SUPABASE_URL); } catch {
  console.error('SUPABASE_URL must be the exact HTTPS URL of the authorized Mozice project.');
  process.exit(2);
}
if (parsedSupabaseUrl.protocol !== 'https:' || parsedSupabaseUrl.hostname !== EXPECTED_SOURCE_PROJECT
  || parsedSupabaseUrl.pathname !== '/' || parsedSupabaseUrl.username || parsedSupabaseUrl.password
  || parsedSupabaseUrl.search || parsedSupabaseUrl.hash) {
  console.error(`Refusing to use a Supabase project other than ${EXPECTED_SOURCE_PROJECT}.`);
  process.exit(2);
}
if (TARGET_BUCKET !== EXPECTED_TARGET_BUCKET) {
  console.error(`Refusing to use an R2 bucket other than ${EXPECTED_TARGET_BUCKET}.`);
  process.exit(2);
}
if (mode === '--apply-refs' && process.env.MEDIA_MIGRATION_WRITES_PAUSED !== 'YES') {
  console.error('Before --apply-refs, pause all writes to media references and set MEDIA_MIGRATION_WRITES_PAUSED=YES.');
  process.exit(2);
}

const normalizedSupabaseUrl = parsedSupabaseUrl.origin;
const supabase = createClient(normalizedSupabaseUrl, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const sourcePublicPrefix = `${normalizedSupabaseUrl}/storage/v1/object/public/`;
const sourceOrigin = parsedSupabaseUrl.origin;
const sourceProject = parsedSupabaseUrl.hostname;
const publicBase = process.env.MEDIA_PUBLIC_BASE_URL?.replace(/\/+$/, '');
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const s3Endpoint = accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '';
const s3 = accessKeyId && secretAccessKey
  ? new AwsClient({ service: 's3', region: 'auto', accessKeyId, secretAccessKey })
  : null;

const referenceColumns = [
  ['profiles', 'avatar_url'],
  ['businesses', 'logo_url'],
  ['businesses', 'banner_url'],
  ['listing_images', 'url'],
  ['listings', 'video_url'],
  ['messages', 'image_url'],
  ['restaurant_dishes', 'image_url'],
  ['videos', 'video_url'],
  ['videos', 'thumbnail_url'],
];

function needR2() {
  if (!publicBase || !accountId || !s3) {
    throw new Error('Set MEDIA_PUBLIC_BASE_URL, CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY as server-side variables.');
  }
  let targetUrl;
  try { targetUrl = new URL(publicBase); } catch {
    throw new Error('MEDIA_PUBLIC_BASE_URL must be a canonical HTTPS media origin.');
  }
  if (targetUrl.protocol !== 'https:' || targetUrl.pathname !== '/' || targetUrl.username || targetUrl.password
    || targetUrl.search || targetUrl.hash) {
    throw new Error('MEDIA_PUBLIC_BASE_URL must be a canonical HTTPS origin without a path, query, or fragment.');
  }
}

function r2ObjectUrl(key) {
  const path = key.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${s3Endpoint}/${encodeURIComponent(TARGET_BUCKET)}/${path}`;
}

function cdnUrl(key) {
  return `${publicBase}/${key.split('/').map((part) => encodeURIComponent(part)).join('/')}`;
}

function sourceRef(url) {
  if (typeof url !== 'string') return null;
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.origin !== sourceOrigin) return null;
  const prefixPath = new URL(sourcePublicPrefix).pathname;
  if (!parsed.pathname.startsWith(prefixPath)) return null;
  const match = parsed.pathname.slice(prefixPath.length).match(/^(images|videos)\/(.+)$/);
  if (!match) return null;
  let name;
  try { name = decodeURIComponent(match[2]); } catch { return null; }
  if (name.split('/').some((part) => part === '.' || part === '..' || part.length === 0)) return null;
  return `${match[1]}\0${name}`;
}

function targetRef(url, targetBySource) {
  const source = sourceRef(url);
  const target = source ? targetBySource.get(source) : null;
  if (!target) return null;
  const parsed = new URL(url);
  return `${target}${parsed.search}${parsed.hash}`;
}

function sourceUrl(bucket, name) {
  return `${sourcePublicPrefix}${bucket}/${name.split('/').map((part) => encodeURIComponent(part)).join('/')}`;
}

function ownerPrefix(name) {
  const first = name.split('/')[0] ?? '';
  return /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(first) ? first : 'unassigned';
}

function targetKey(bucket, name) {
  return `owners/${ownerPrefix(name)}/${bucket}/${name}`;
}

function mediaType(item, blob, name) {
  const fromMetadata = item.metadata?.mimetype || item.metadata?.contentType || blob.type;
  if (typeof fromMetadata === 'string' && /^(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime))$/.test(fromMetadata)) return fromMetadata;
  const extension = name.split('.').pop()?.toLowerCase();
  const byExtension = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', qt: 'video/quicktime',
  };
  return byExtension[extension] || null;
}

const MIME_EXTENSIONS = {
  'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'], 'image/webp': ['webp'],
  'video/mp4': ['mp4'], 'video/webm': ['webm'], 'video/quicktime': ['mov', 'qt'],
};

function verifyMediaFile(name, contentType, bytes) {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  if (!MIME_EXTENSIONS[contentType]?.includes(extension)) throw new Error(`File extension does not match ${contentType}: ${name}`);
  const ascii = (start, end) => bytes.subarray(start, end).toString('latin1');
  let signatureMatches = false;
  if (contentType === 'image/jpeg') signatureMatches = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  else if (contentType === 'image/png') signatureMatches = bytes.length >= 8 && ascii(0, 8) === '\x89PNG\r\n\x1a\n';
  else if (contentType === 'image/webp') signatureMatches = bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
  else if (contentType === 'video/webm') signatureMatches = bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  else if (contentType === 'video/mp4') signatureMatches = bytes.length >= 12 && ascii(4, 8) === 'ftyp';
  else if (contentType === 'video/quicktime') signatureMatches = bytes.length >= 12 && ascii(4, 8) === 'ftyp' && ascii(8, 12) === 'qt  ';
  if (!signatureMatches) throw new Error(`File signature does not match ${contentType}: ${name}`);
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function listFilesRecursively(bucket, folder = '', depth = 0) {
  if (depth > 12) throw new Error(`Storage directory nesting is unexpectedly deep in ${bucket}/${folder}`);
  const output = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, {
      limit: 1000,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) throw new Error(`Cannot list Supabase bucket ${bucket}: ${error.message}`);
    const rows = data ?? [];
    for (const item of rows) {
      if (item.name === '.emptyFolderPlaceholder') continue;
      const name = folder ? `${folder}/${item.name}` : item.name;
      if (item.id === null) output.push(...await listFilesRecursively(bucket, name, depth + 1));
      else output.push({ bucket, name, metadata: item.metadata ?? {}, updatedAt: item.updated_at ?? null });
    }
    if (rows.length < 1000) break;
  }
  return output;
}

async function listAllObjects() {
  const all = [];
  for (const bucket of SOURCE_BUCKETS) all.push(...await listFilesRecursively(bucket));
  return all;
}

async function s3Request(method, key, headers = {}, body) {
  const request = new Request(r2ObjectUrl(key), { method, headers, body });
  return fetch(await s3.sign(request));
}

function inventorySignature(items) {
  const rows = items.map((item) => [item.bucket, item.name, item.updatedAt ?? null, item.metadata?.size ?? null])
    .sort((a, b) => `${a[0]}\0${a[1]}`.localeCompare(`${b[0]}\0${b[1]}`));
  return JSON.stringify(rows);
}

async function downloadSource(bucket, name) {
  const { data, error } = await supabase.storage.from(bucket).download(name);
  if (error || !data) throw new Error(`Cannot download Supabase object ${bucket}/${name}: ${error?.message ?? 'empty response'}`);
  return data;
}

async function inspectR2(key, expected) {
  const head = await s3Request('HEAD', key);
  if (!head.ok) throw new Error(`R2 HEAD verification failed for ${key} (HTTP ${head.status})`);
  const size = Number(head.headers.get('content-length'));
  const recordedHash = head.headers.get('x-amz-meta-sha256');
  const contentType = head.headers.get('content-type');
  if (size !== expected.size || recordedHash !== expected.sha256
    || (expected.contentType && contentType !== expected.contentType)) throw new Error(`R2 metadata verification failed for ${key}`);
  const response = await s3Request('GET', key);
  if (!response.ok) throw new Error(`R2 read-back verification failed for ${key} (HTTP ${response.status})`);
  const downloaded = Buffer.from(await response.arrayBuffer());
  if (downloaded.length !== expected.size || sha256(downloaded) !== expected.sha256) {
    throw new Error(`R2 SHA-256 read-back mismatch for ${key}`);
  }
}

async function audit() {
  const files = await listAllObjects();
  const summary = new Map(SOURCE_BUCKETS.map((bucket) => [bucket, { files: 0, knownBytes: 0, unknownSizeObjects: 0 }]));
  for (const file of files) {
    const bucket = summary.get(file.bucket);
    bucket.files += 1;
    const size = Number(file.metadata?.size);
    if (file.metadata?.size == null || !Number.isFinite(size) || size < 0) bucket.unknownSizeObjects += 1;
    else bucket.knownBytes += size;
  }
  console.log(JSON.stringify({
    mode: 'audit-only',
    sourceBuckets: Object.fromEntries(summary),
    totalObjects: files.length,
    knownBytesTotal: [...summary.values()].reduce((sum, item) => sum + item.knownBytes, 0),
    totalByteCountIsExact: [...summary.values()].every((item) => item.unknownSizeObjects === 0),
    targetBucket: TARGET_BUCKET,
    sourceCopiesDeleted: false,
    referencesUpdated: false,
  }, null, 2));
}

async function copyAndVerify() {
  needR2();
  const files = await listAllObjects();
  const originalInventory = inventorySignature(files);
  const manifest = {
    version: 2,
    createdAt: new Date().toISOString(),
    sourceProject,
    targetBucket: TARGET_BUCKET,
    targetBase: publicBase,
    sourceInventory: files.map((item) => ({
      bucket: item.bucket,
      name: item.name,
      updatedAt: item.updatedAt ?? null,
      metadataSize: item.metadata?.size ?? null,
    })),
    objects: [],
  };
  for (let index = 0; index < files.length; index += 1) {
    const item = files[index];
    const blob = await downloadSource(item.bucket, item.name);
    const bytes = Buffer.from(await blob.arrayBuffer());
    const contentType = mediaType(item, blob, item.name);
    if (!contentType) throw new Error(`Unsupported media type; refusing to copy ${item.bucket}/${item.name}`);
    verifyMediaFile(item.name, contentType, bytes);
    const limit = contentType.startsWith('image/') ? 2 * 1024 * 1024 : 50 * 1024 * 1024;
    if (!bytes.length || bytes.length > limit) throw new Error(`Object violates existing media limits: ${item.bucket}/${item.name}`);
    const hash = sha256(bytes);
    const key = targetKey(item.bucket, item.name);
    console.log(`[${index + 1}/${files.length}] Copy and SHA-256 verify ${item.bucket}/${item.name}`);
    const put = await s3Request('PUT', key, {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'x-amz-meta-sha256': hash,
      'x-amz-meta-source-bucket': item.bucket,
    }, bytes);
    if (!put.ok) throw new Error(`R2 PUT failed for ${key} (HTTP ${put.status})`);
    await inspectR2(key, { size: bytes.length, sha256: hash, contentType });
    manifest.objects.push({
      sourceBucket: item.bucket,
      sourceName: item.name,
      ownerId: ownerPrefix(item.name),
      sourceUrl: sourceUrl(item.bucket, item.name),
      key,
      targetUrl: cdnUrl(key),
      contentType,
      size: bytes.length,
      sha256: hash,
      verified: true,
    });
  }
  const finalInventory = await listAllObjects();
  if (inventorySignature(finalInventory) !== originalInventory) {
    throw new Error('Supabase media inventory changed during copy; do not apply references, rerun audit/copy after writes are paused.');
  }
  await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  console.log(JSON.stringify({ copiedAndVerified: manifest.objects.length, targetBucket: TARGET_BUCKET, manifestPath: MANIFEST_PATH, sourceCopiesDeleted: false, referencesUpdated: false }, null, 2));
}

async function referenceRows(table, column, callback) {
  let lastId = null;
  for (;;) {
    let query = supabase.from(table).select(`id,${column}`).order('id', { ascending: true }).limit(1000);
    if (lastId !== null) query = query.gt('id', lastId);
    const { data, error } = await query;
    if (error) throw new Error(`Cannot inspect ${table}.${column}: ${error.message}`);
    const rows = data ?? [];
    for (const row of rows) await callback(row);
    if (rows.length < 1000) break;
    lastId = rows[rows.length - 1].id;
  }
}

function replaceJsonStrings(value, targetBySource, counters) {
  if (typeof value === 'string') {
    const key = sourceRef(value);
    const replacement = targetRef(value, targetBySource);
    if (replacement) {
      counters.changed += 1;
      return replacement;
    }
    if (key) counters.remaining += 1;
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => replaceJsonStrings(item, targetBySource, counters));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, replaceJsonStrings(child, targetBySource, counters)]));
  }
  return value;
}

async function verifyManifest(manifest) {
  if (!manifest || manifest.version !== 2 || manifest.sourceProject !== sourceProject || manifest.targetBucket !== TARGET_BUCKET || manifest.targetBase !== publicBase || !Array.isArray(manifest.sourceInventory) || !Array.isArray(manifest.objects)) {
    throw new Error('Manifest source or target does not match the configured Supabase project, R2 bucket and CDN domain');
  }
  const currentFiles = await listAllObjects();
  const expectedInventory = JSON.stringify(manifest.sourceInventory.map((item) => [item.bucket, item.name, item.updatedAt ?? null, item.metadataSize ?? null])
    .sort((a, b) => `${a[0]}\0${a[1]}`.localeCompare(`${b[0]}\0${b[1]}`)));
  if (inventorySignature(currentFiles) !== expectedInventory || manifest.sourceInventory.length !== manifest.objects.length) {
    throw new Error('Manifest inventory no longer matches the current Supabase buckets; rerun audit/copy before updating references');
  }
  const seenSources = new Set();
  const inventorySources = new Set(manifest.sourceInventory.map((item) => `${item.bucket}\0${item.name}`));
  for (const item of manifest.objects) {
    if (!item || !SOURCE_BUCKETS.includes(item.sourceBucket) || typeof item.sourceName !== 'string' || !item.sourceName || item.sourceName.split('/').some((part) => part === '.' || part === '..' || part.length === 0)) {
      throw new Error('Manifest contains an invalid source bucket or object name');
    }
    const sourceIdentity = `${item.sourceBucket}\0${item.sourceName}`;
    if (seenSources.has(sourceIdentity) || !inventorySources.has(sourceIdentity)) throw new Error('Manifest contains a duplicate or unlisted source object');
    seenSources.add(sourceIdentity);
    const expectedKey = targetKey(item.sourceBucket, item.sourceName);
    if (!item.verified || !Number.isSafeInteger(item.size) || item.size <= 0 || !/^[a-f0-9]{64}$/.test(item.sha256 || '') || item.key !== expectedKey || item.ownerId !== ownerPrefix(item.sourceName) || item.sourceUrl !== sourceUrl(item.sourceBucket, item.sourceName) || item.targetUrl !== cdnUrl(expectedKey)) {
      throw new Error('Manifest contains a mismatched, unverified or incomplete object');
    }
    if (!MIME_EXTENSIONS[item.contentType]?.includes(item.sourceName.split('.').pop()?.toLowerCase() ?? '')) {
      throw new Error('Manifest contains a MIME/extension mismatch');
    }
    await inspectR2(item.key, { size: item.size, sha256: item.sha256, contentType: item.contentType });
  }
}

async function applyReferences() {
  needR2();
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  await verifyManifest(manifest);
  const targetBySource = new Map(manifest.objects.map((item) => [`${item.sourceBucket}\0${item.sourceName}`, item.targetUrl]));
  const updated = {};
  for (const [table, column] of referenceColumns) {
    let changed = 0;
    await referenceRows(table, column, async (row) => {
      const key = sourceRef(row[column]);
      const target = key ? targetRef(row[column], targetBySource) : null;
      if (!target) return;
      const { data: updatedRows, error } = await supabase.from(table).update({ [column]: target })
        .eq('id', row.id).eq(column, row[column]).select('id');
      if (error) throw new Error(`Cannot update ${table}.${column} id=${row.id}: ${error.message}`);
      if (!updatedRows || updatedRows.length !== 1) throw new Error(`${table}.${column} id=${row.id} changed concurrently; stop and rerun after review.`);
      changed += 1;
    });
    updated[`${table}.${column}`] = changed;
  }

  let settingsChanged = 0;
  let lastKey = null;
  for (;;) {
    let query = supabase.from('platform_settings').select('key,value,updated_at').order('key', { ascending: true }).limit(1000);
    if (lastKey !== null) query = query.gt('key', lastKey);
    const { data, error } = await query;
    if (error) throw new Error(`Cannot inspect platform settings: ${error.message}`);
    const rows = data ?? [];
    for (const row of rows) {
      const counters = { changed: 0, remaining: 0 };
      const nextValue = replaceJsonStrings(row.value, targetBySource, counters);
      if (counters.changed) {
        let updateQuery = supabase.from('platform_settings').update({ value: nextValue }).eq('key', row.key);
        updateQuery = row.updated_at == null ? updateQuery.is('updated_at', null) : updateQuery.eq('updated_at', row.updated_at);
        const { data: updatedRows, error: updateError } = await updateQuery.select('key');
        if (updateError) throw new Error(`Cannot update platform setting ${row.key}: ${updateError.message}`);
        if (!updatedRows || updatedRows.length !== 1) throw new Error(`Platform setting ${row.key} changed concurrently; rerun reference migration after review.`);
        settingsChanged += counters.changed;
      }
    }
    if (rows.length < 1000) break;
    lastKey = rows[rows.length - 1].key;
  }
  updated['platform_settings.value'] = settingsChanged;

  let remaining = 0;
  for (const [table, column] of referenceColumns) {
    await referenceRows(table, column, async (row) => { if (sourceRef(row[column])) remaining += 1; });
  }
  let lastSettingsKey = null;
  for (;;) {
    let query = supabase.from('platform_settings').select('key,value').order('key', { ascending: true }).limit(1000);
    if (lastSettingsKey !== null) query = query.gt('key', lastSettingsKey);
    const { data, error } = await query;
    if (error) throw new Error(`Cannot verify old references in platform settings: ${error.message}`);
    const rows = data ?? [];
    for (const row of rows) {
      const counters = { changed: 0, remaining: 0 };
      replaceJsonStrings(row.value, new Map(), counters);
      remaining += counters.remaining;
    }
    if (rows.length < 1000) break;
    lastSettingsKey = rows[rows.length - 1].key;
  }
  console.log(JSON.stringify({
    referencesUpdated: updated,
    oldSupabaseMediaReferencesRemaining: remaining,
    allObjectsReadBackVerified: manifest.objects.length,
    sourceCopiesDeleted: false,
    manifestPath: MANIFEST_PATH,
  }, null, 2));
  if (remaining > 0) throw new Error('Some references still point to the old public media buckets; do not delete old objects.');
}

if (mode === '--audit') await audit();
else if (mode === '--copy') await copyAndVerify();
else await applyReferences();
