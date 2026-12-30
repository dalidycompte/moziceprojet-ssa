/// <reference types="@cloudflare/workers-types" />
import {
  decodeSample,
  IMAGE_LIMIT,
  isAllowedOrigin,
  isUuid,
  MAX_MULTIPART_PARTS,
  MULTIPART_THRESHOLD,
  MIME_EXTENSIONS,
  matchesSignature,
  normalizePurpose,
  parseGeneratedUploadKey,
  PART_SIZE,
  safeExtension,
  validateMultipartParts,
  VIDEO_LIMIT,
  type Purpose,
} from './validation';

interface Env {
  MEDIA_BUCKET: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  MEDIA_PUBLIC_BASE_URL: string;
  ALLOWED_ORIGINS: string;
}

interface AuthUser {
  id: string;
}

interface Profile {
  role?: string | null;
}

interface UploadInput {
  fileName: string;
  contentType: string;
  size: number;
  firstBytes: string;
  purpose: Purpose;
  resourceId: string | null;
}

function json(data: unknown, status = 200, origin?: string): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    headers.set('Vary', 'Origin');
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function corsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return '';
  return isAllowedOrigin(origin, env.ALLOWED_ORIGINS) ? origin : null;
}

function publicBase(env: Env): string {
  const value = env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  if (!value || !/^https:\/\//i.test(value)) throw new Error('MEDIA_PUBLIC_BASE_URL is not configured');
  return value;
}

async function supabaseUser(request: Request, env: Env): Promise<{ user: AuthUser; token: string }> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!token || token === authorization) throw new Response('Unauthorized', { status: 401 });
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Response('Unauthorized', { status: 401 });
  const user = (await response.json()) as AuthUser;
  if (!user.id) throw new Response('Unauthorized', { status: 401 });
  return { user, token };
}

async function supabaseSelect<T>(env: Env, token: string, table: string, filters: Record<string, string>, select: string): Promise<T[]> {
  const query = new URLSearchParams({ select, ...filters, limit: '2' });
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/${table}?${query}`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error('Unable to verify media ownership');
  return (await response.json()) as T[];
}

async function isAdmin(env: Env, token: string, userId: string): Promise<boolean> {
  const rows = await supabaseSelect<Profile>(env, token, 'profiles', { id: `eq.${userId}` }, 'role');
  return rows[0]?.role === 'admin';
}

async function authorizePurpose(
  env: Env,
  token: string,
  user: AuthUser,
  purpose: Purpose,
  resourceId: string | null,
): Promise<{ ownerId: string; isAdmin: boolean }> {
  const admin = await isAdmin(env, token, user.id);
  if (purpose === 'profileAvatar') {
    if (resourceId && resourceId !== user.id && !admin) throw new Response('Forbidden', { status: 403 });
    return { ownerId: resourceId && admin ? resourceId : user.id, isAdmin: admin };
  }
  if (purpose === 'adminSettings') {
    if (!admin) throw new Response('Forbidden', { status: 403 });
    return { ownerId: user.id, isAdmin: true };
  }
  if (!resourceId) return { ownerId: user.id, isAdmin: admin };

  if (purpose === 'businessLogo' || purpose === 'businessBanner') {
    const rows = await supabaseSelect<{ id: string; owner_id: string }>(env, token, 'businesses', { id: `eq.${resourceId}` }, 'id,owner_id');
    const business = rows[0];
    if (!business || (business.owner_id !== user.id && !admin)) throw new Response('Forbidden', { status: 403 });
    return { ownerId: business.owner_id, isAdmin: admin };
  }
  if (purpose === 'messageImage') {
    const rows = await supabaseSelect<{ id: string; owner_id: string | null; client_id: string | null }>(env, token, 'conversations', { id: `eq.${resourceId}` }, 'id,owner_id,client_id');
    const conversation = rows[0];
    if (!conversation || (conversation.owner_id !== user.id && conversation.client_id !== user.id && !admin)) {
      throw new Response('Forbidden', { status: 403 });
    }
    return { ownerId: user.id, isAdmin: admin };
  }
  const rows = await supabaseSelect<{ id: string; owner_id: string }>(env, token, 'listings', { id: `eq.${resourceId}` }, 'id,owner_id');
  const listing = rows[0];
  if (!listing || (listing.owner_id !== user.id && !admin)) throw new Response('Forbidden', { status: 403 });
  return { ownerId: listing.owner_id, isAdmin: admin };
}

function keyFor(ownerId: string, purpose: Purpose, resourceId: string | null, extension: string): string {
  const segments = [
    'owners', ownerId, purpose,
    resourceId ? resourceId.replace(/[^a-zA-Z0-9_-]/g, '') : 'unlinked',
    'upload',
    `${crypto.randomUUID()}.${extension}`,
  ];
  return segments.join('/');
}

function publishedPath(path: NonNullable<ReturnType<typeof parseGeneratedUploadKey>>) {
  const segments = [...path.segments];
  segments.splice(4, 1);
  return { ...path, key: segments.join('/'), segments };
}

function publicMediaUrl(env: Env, key: string): string {
  return `${publicBase(env)}/${key.split('/').map((part) => encodeURIComponent(part)).join('/')}`;
}

async function prepareUpload(request: Request, env: Env): Promise<Response> {
  const { user, token } = await supabaseUser(request, env);
  let input: Partial<UploadInput>;
  try {
    input = (await request.json()) as Partial<UploadInput>;
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }
  if (!input || typeof input !== 'object') return json({ error: 'Invalid upload request' }, 400);
  let purpose: Purpose;
  try { purpose = normalizePurpose(input.purpose); } catch { return json({ error: 'Unsupported media purpose' }, 400); }
  const type = input.contentType;
  if (typeof type !== 'string' || !MIME_EXTENSIONS[type]) return json({ error: 'Unsupported MIME type' }, 415);
  if (input.resourceId !== undefined && input.resourceId !== null && !isUuid(input.resourceId)) {
    return json({ error: 'Invalid resource identifier' }, 400);
  }
  if (typeof input.fileName !== 'string' || typeof input.firstBytes !== 'string'
    || !Number.isSafeInteger(input.size) || (input.size as number) < 1) {
    return json({ error: 'Invalid upload metadata' }, 400);
  }
  const resourceId = input.resourceId ?? null;
  const isImage = type.startsWith('image/');
  const isVideo = type.startsWith('video/');
  const max = isImage ? IMAGE_LIMIT : isVideo ? VIDEO_LIMIT : 0;
  if (!max || (input.size as number) > max) return json({ error: 'File exceeds the allowed size limit' }, 413);
  let extension: string;
  let sample: Uint8Array;
  try {
    extension = safeExtension(input.fileName, type);
    sample = decodeSample(input.firstBytes);
  } catch {
    return json({ error: 'Invalid file name or signature sample' }, 400);
  }
  if (!matchesSignature(type, sample)) return json({ error: 'The file signature does not match its declared type' }, 415);
  if ((purpose === 'listingVideo' && !isVideo) || (purpose !== 'listingVideo' && isVideo)) {
    return json({ error: 'The file type does not match the selected media purpose' }, 415);
  }
  try {
    const { ownerId } = await authorizePurpose(env, token, user, purpose, resourceId);
    const key = keyFor(ownerId, purpose, resourceId, extension);
    const metadata = {
      'expected-size': String(input.size),
      'owner-id': ownerId,
      'uploaded-by': user.id,
      purpose,
    };
    if ((input.size as number) > MULTIPART_THRESHOLD) {
      const upload = await env.MEDIA_BUCKET.createMultipartUpload(key, {
        httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' },
        customMetadata: metadata,
      });
      const partCount = Math.ceil((input.size as number) / PART_SIZE);
      return json({ key, multipart: true, uploadId: upload.uploadId, partSize: PART_SIZE, partCount });
    }
    return json({ key, multipart: false });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error('media prepare failed', error);
    return json({ error: error instanceof Error && error.message.includes('configured') ? 'R2 storage configuration is incomplete' : 'Unable to authorize this upload' }, 503);
  }
}

async function uploadObject(request: Request, env: Env): Promise<Response> {
  const { user, token } = await supabaseUser(request, env);
  const url = new URL(request.url);
  const path = parseGeneratedUploadKey(url.searchParams.get('key'));
  const contentType = url.searchParams.get('contentType') ?? '';
  const size = Number(url.searchParams.get('size'));
  if (!path || !MIME_EXTENSIONS[contentType] || !Number.isSafeInteger(size) || size < 1 || size > MULTIPART_THRESHOLD) {
    return json({ error: 'Invalid single-part upload request' }, 400);
  }
  const isVideo = contentType.startsWith('video/');
  const max = contentType.startsWith('image/') ? IMAGE_LIMIT : isVideo ? VIDEO_LIMIT : 0;
  if (!max || size > max || (path.purposeOrBucket === 'listingVideo') !== isVideo) {
    return json({ error: 'File exceeds the allowed size or purpose limit' }, 413);
  }
  try {
    const resourceId = path.segments[3] === 'unlinked' ? null : path.segments[3];
    const { ownerId } = await authorizePurpose(env, token, user, path.purposeOrBucket as Purpose, resourceId);
    if (ownerId !== path.ownerId) return json({ error: 'Forbidden' }, 403);
    if (!request.body) return json({ error: 'Missing upload body' }, 400);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength !== size) return json({ error: 'Uploaded size does not match the declared size' }, 400);
    if (!matchesSignature(contentType, bytes.subarray(0, 64))) return json({ error: 'File signature does not match its declared type' }, 415);
    if (await env.MEDIA_BUCKET.head(path.key)) {
      await verifyObject(env, path, size);
      return json({ uploaded: true });
    }
    await env.MEDIA_BUCKET.put(path.key, bytes, {
      httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' },
      customMetadata: {
        'expected-size': String(size),
        'owner-id': ownerId,
        'uploaded-by': user.id,
        purpose: path.purposeOrBucket,
      },
    });
    await verifyObject(env, path, size, true);
    return json({ uploaded: true });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error('media object upload failed', error);
    return json({ error: 'Unable to upload or validate this media' }, 400);
  }
}

async function uploadPart(request: Request, env: Env): Promise<Response> {
  const { user, token } = await supabaseUser(request, env);
  const url = new URL(request.url);
  const path = parseGeneratedUploadKey(url.searchParams.get('key'));
  const uploadId = url.searchParams.get('uploadId') ?? '';
  const partNumber = Number(url.searchParams.get('partNumber'));
  const length = Number(request.headers.get('Content-Length'));
  if (!path || !uploadId || uploadId.length > 512 || /[\s\u0000-\u001f\u007f]/u.test(uploadId)
    || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_MULTIPART_PARTS
    || (Number.isSafeInteger(length) && length > PART_SIZE) || !request.body) {
    return json({ error: 'Invalid multipart part request' }, 400);
  }
  try {
    const resourceId = path.segments[3] === 'unlinked' ? null : path.segments[3];
    const { ownerId } = await authorizePurpose(env, token, user, path.purposeOrBucket as Purpose, resourceId);
    if (ownerId !== path.ownerId) return json({ error: 'Forbidden' }, 403);
    const upload = env.MEDIA_BUCKET.resumeMultipartUpload(path.key, uploadId);
    const part = await upload.uploadPart(partNumber, request.body);
    return json({ partNumber: part.partNumber, etag: part.etag });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error('media multipart part upload failed', error);
    return json({ error: 'Unable to upload this video part' }, 400);
  }
}

async function verifyObject(
  env: Env,
  path: NonNullable<ReturnType<typeof parseGeneratedUploadKey>>,
  declaredSize?: number,
  cleanupInvalidStage = false,
): Promise<{ size: number; contentType: string }> {
  const key = path.key;
  const head = await env.MEDIA_BUCKET.head(key);
  if (!head) throw new Response('Uploaded object was not found', { status: 404 });
  const contentType = head.httpMetadata?.contentType ?? '';
  const isVideo = contentType.startsWith('video/');
  const max = contentType.startsWith('image/') ? IMAGE_LIMIT : isVideo ? VIDEO_LIMIT : 0;
  const expectedSize = Number(head.customMetadata?.['expected-size']);
  const uploadedBy = head.customMetadata?.['uploaded-by'];
  const identityMatches = head.customMetadata?.['owner-id'] === path.ownerId
    && isUuid(uploadedBy)
    && head.customMetadata?.purpose === path.purposeOrBucket;
  if (!identityMatches) throw new Response('Uploaded object identity does not match its managed key', { status: 403 });
  const metadataMatches = Number.isSafeInteger(expectedSize)
    && expectedSize === head.size;
  if (!max || head.size < 1 || head.size > max || (declaredSize !== undefined && head.size !== declaredSize)
    || !metadataMatches || (path.purposeOrBucket === 'listingVideo') !== isVideo) {
    if (cleanupInvalidStage) await env.MEDIA_BUCKET.delete(key);
    throw new Response('Uploaded object failed size or type validation', { status: 415 });
  }
  const range = await env.MEDIA_BUCKET.get(key, { range: { offset: 0, length: 64 } });
  if (!range) throw new Response('Uploaded object could not be inspected', { status: 500 });
  const sample = new Uint8Array(await range.arrayBuffer());
  const fileName = path.segments[path.segments.length - 1] ?? '';
  const extension = fileName.split('.').pop() ?? '';
  if (!matchesSignature(contentType, sample) || !MIME_EXTENSIONS[contentType]?.includes(extension)) {
    if (cleanupInvalidStage) await env.MEDIA_BUCKET.delete(key);
    throw new Response('Uploaded object failed file signature validation', { status: 415 });
  }
  return { size: head.size, contentType };
}

async function completeUpload(request: Request, env: Env): Promise<Response> {
  const { user, token } = await supabaseUser(request, env);
  const body = (await request.json().catch(() => null)) as {
    key?: string;
    uploadId?: string;
    parts?: { partNumber: number; etag: string }[];
  } | null;
  if (!body?.key) return json({ error: 'Missing object key' }, 400);
  const path = parseGeneratedUploadKey(body.key);
  if (!path) return json({ error: 'Invalid managed upload key' }, 400);
  if (path.ownerId !== user.id && !(await isAdmin(env, token, user.id))) {
    return json({ error: 'Forbidden' }, 403);
  }
  const published = publishedPath(path);
  try {
    if (await env.MEDIA_BUCKET.head(published.key)) {
      await verifyObject(env, published);
      return json({ url: publicMediaUrl(env, published.key) });
    }

    if (body.uploadId !== undefined) {
      if (typeof body.uploadId !== 'string' || body.uploadId.length > 512 || /[\s\u0000-\u001f\u007f]/u.test(body.uploadId)) {
        return json({ error: 'Invalid multipart completion' }, 400);
      }
      const parts = validateMultipartParts(body.parts);
      if (!parts) return json({ error: 'Invalid multipart part list or non-consecutive parts' }, 400);
      if (!await env.MEDIA_BUCKET.head(path.key)) {
        const upload = env.MEDIA_BUCKET.resumeMultipartUpload(path.key, body.uploadId);
        try {
          await upload.complete(parts);
        } catch (error) {
          if (!await env.MEDIA_BUCKET.head(path.key)) throw error;
        }
      }
    }

    const object = await verifyObject(env, path, undefined, true);
    const staged = await env.MEDIA_BUCKET.get(path.key);
    if (!staged) throw new Response('Uploaded object was not found', { status: 404 });
    await env.MEDIA_BUCKET.put(published.key, staged.body, {
      httpMetadata: staged.httpMetadata,
      customMetadata: staged.customMetadata,
    });
    await verifyObject(env, published, object.size);
    await env.MEDIA_BUCKET.delete(path.key);
    const url = publicMediaUrl(env, published.key);
    console.log('media upload completed', { owner: path.ownerId, key: published.key, size: object.size, type: object.contentType });
    return json({ url });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error('media completion failed', error);
    return json({ error: 'Unable to complete or validate the upload' }, 400);
  }
}

async function abortUpload(request: Request, env: Env): Promise<Response> {
  const { user, token } = await supabaseUser(request, env);
  const body = (await request.json().catch(() => null)) as { key?: string; uploadId?: string } | null;
  if (!body?.key || typeof body.uploadId !== 'string' || !body.uploadId || body.uploadId.length > 512
    || /[\s\u0000-\u001f\u007f]/u.test(body.uploadId)) return json({ error: 'Invalid multipart abort request' }, 400);
  const path = parseGeneratedUploadKey(body.key);
  if (!path) return json({ error: 'Invalid managed upload key' }, 400);
  if (path.ownerId !== user.id && !(await isAdmin(env, token, user.id))) return json({ error: 'Forbidden' }, 403);
  try {
    await env.MEDIA_BUCKET.resumeMultipartUpload(path.key, body.uploadId).abort();
    return json({ aborted: true });
  } catch (error) {
    console.error('media multipart abort failed', error);
    return json({ error: 'Unable to abort multipart upload' }, 400);
  }
}

async function deleteMedia(_request: Request, _env: Env): Promise<Response> {
  return json({ error: 'R2 media deletion is disabled until reference checks and deletion can be coordinated atomically.' }, 503);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = corsOrigin(request, env);
    if (origin === null) return json({ error: 'Origin not allowed' }, 403);
    if (request.method === 'OPTIONS') {
      if (!origin) return new Response(null, { status: 204 });
      const headers = new Headers({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      });
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin || undefined);
    const path = new URL(request.url).pathname;
    try {
      let response: Response;
      if (path === '/v1/uploads/prepare') response = await prepareUpload(request, env);
      else if (path === '/v1/uploads/object') response = await uploadObject(request, env);
      else if (path === '/v1/uploads/part') response = await uploadPart(request, env);
      else if (path === '/v1/uploads/complete') response = await completeUpload(request, env);
      else if (path === '/v1/uploads/abort') response = await abortUpload(request, env);
      else if (path === '/v1/media/delete') response = await deleteMedia(request, env);
      else response = json({ error: 'Not found' }, 404);
      if (!origin) return response;
      const headers = new Headers(response.headers);
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      headers.set('Vary', 'Origin');
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch (error) {
      if (error instanceof Response) return json({ error: error.status === 401 ? 'Unauthorized' : 'Forbidden' }, error.status, origin || undefined);
      console.error('media worker request failed', error);
      return json({ error: 'Internal media service error' }, 500, origin || undefined);
    }
  },
} satisfies ExportedHandler<Env>;
