import { supabase } from '@/db/supabase';

export type MediaPurpose =
  | 'listingImage'
  | 'listingVideo'
  | 'dishImage'
  | 'messageImage'
  | 'profileAvatar'
  | 'businessLogo'
  | 'businessBanner'
  | 'adminSettings';

export interface MediaUploadContext {
  purpose: MediaPurpose;
  resourceId?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

interface PrepareResponse {
  key: string;
  multipart: boolean;
  uploadId?: string;
  partSize?: number;
  partCount?: number;
}

interface MultipartSession {
  key: string;
  uploadId: string;
  partSize: number;
  partCount: number;
  completedParts: { partNumber: number; etag: string }[];
}

const WORKER_URL = import.meta.env.VITE_MEDIA_WORKER_URL?.replace(/\/+$/, '');
export const isR2MediaConfigured = Boolean(WORKER_URL);
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const RETRY_LIMIT = 2;
const multipartFallback = new Map<string, MultipartSession>();

async function resumeStorageKey(file: File, userId: string, context: MediaUploadContext, firstBytes: Uint8Array): Promise<string> {
  const fingerprint = [userId, context.purpose, context.resourceId ?? '', file.name, file.size, file.lastModified, toBase64(firstBytes)].join('\u001f');
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fingerprint));
    return `mozice-r2-upload:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return `mozice-r2-upload:${encodeURIComponent(fingerprint)}`;
  }
}

function readMultipartSession(storageKey: string): MultipartSession | null {
  let raw: string | null = null;
  try { raw = sessionStorage.getItem(storageKey); } catch { /* stockage navigateur facultatif */ }
  if (!raw) return multipartFallback.get(storageKey) ?? null;
  try {
    const value = JSON.parse(raw) as MultipartSession;
    if (!value.key || !value.uploadId || !Number.isSafeInteger(value.partSize) || !Number.isSafeInteger(value.partCount)
      || value.partSize <= 0 || value.partCount < 2 || value.partCount > 7 || !Array.isArray(value.completedParts)
      || value.completedParts.some((part) => !Number.isInteger(part.partNumber) || part.partNumber < 1
        || part.partNumber > value.partCount || typeof part.etag !== 'string' || !/^[a-f0-9-]{8,128}$/i.test(part.etag))) return null;
    return value;
  } catch {
    return null;
  }
}

function writeMultipartSession(storageKey: string, session: MultipartSession): void {
  multipartFallback.set(storageKey, session);
  try { sessionStorage.setItem(storageKey, JSON.stringify(session)); } catch { /* reprise mémoire toujours disponible */ }
}

function clearMultipartSession(storageKey: string): void {
  multipartFallback.delete(storageKey);
  try { sessionStorage.removeItem(storageKey); } catch { /* ignore */ }
}

function extension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() ?? '';
}

function assertFile(file: File, kind: 'image' | 'video'): void {
  const imageTypes: Record<string, string[]> = {
    'image/jpeg': ['jpg', 'jpeg'],
    'image/png': ['png'],
    'image/webp': ['webp'],
  };
  const videoTypes: Record<string, string[]> = {
    'video/mp4': ['mp4'],
    'video/webm': ['webm'],
    'video/quicktime': ['mov', 'qt'],
  };
  const allowed = kind === 'image' ? imageTypes : videoTypes;
  const maxBytes = kind === 'image' ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES;
  if (!allowed[file.type]?.includes(extension(file.name))) {
    throw new Error(kind === 'image'
      ? 'Seules les images JPG, PNG et WEBP sont acceptées.'
      : 'Seules les vidéos MP4, WEBM et MOV sont acceptées.');
  }
  if (!file.size || file.size > maxBytes) {
    throw new Error(kind === 'image' ? 'La taille de l’image ne doit pas dépasser 2 Mo.' : 'La vidéo ne doit pas dépasser 50 Mo.');
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function getSessionToken(expectedUserId: string): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data.session;
  if (!session?.access_token || !session.user?.id) throw new Error('Connectez-vous à nouveau avant d’envoyer un média.');
  if (session.user.id !== expectedUserId) throw new Error('La session ne correspond pas à l’utilisateur connecté.');
  return session.access_token;
}

async function workerRequest<T>(path: string, token: string, body: unknown): Promise<T> {
  if (!WORKER_URL) throw new Error('Le service média R2 n’est pas configuré pour cette version de l’application.');
  let response: Response;
  try {
    response = await fetch(`${WORKER_URL}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Connexion au service média impossible. Vérifiez Internet puis réessayez.');
  }
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    if (response.status === 401) throw new Error('Votre session a expiré. Connectez-vous puis réessayez.');
    if (response.status === 403) throw new Error('Vous n’êtes pas autorisé à envoyer ce média.');
    if (response.status === 409) throw new Error('Ce média est encore utilisé et ne peut pas être supprimé.');
    if (response.status === 413) throw new Error('La taille du fichier dépasse la limite autorisée.');
    if (response.status === 503) throw new Error('Le stockage média n’est pas encore configuré.');
    throw new Error(payload.error || 'L’opération sur le média a échoué. Réessayez.');
  }
  return payload;
}

function putWithProgress(
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Envoi annulé.'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    Object.entries(headers).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    xhr.upload.onprogress = (event) => onProgress(event.loaded, event.total || body.size);
    xhr.onerror = () => reject(new Error('Envoi interrompu. Vérifiez votre connexion et réessayez.'));
    xhr.onabort = () => reject(new Error('Envoi annulé.'));
    xhr.ontimeout = () => reject(new Error('L’envoi a expiré. Réessayez.'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const payload = JSON.parse(xhr.responseText || '{}') as { etag?: unknown };
          resolve(typeof payload.etag === 'string' ? payload.etag.replace(/^"|"$/g, '') : '');
        } catch {
          resolve('');
        }
        return;
      }
      let message = `L’envoi a échoué (HTTP ${xhr.status}). Réessayez.`;
      try {
        const payload = JSON.parse(xhr.responseText) as { error?: unknown };
        if (typeof payload.error === 'string') message = `${payload.error} (HTTP ${xhr.status})`;
      } catch { /* réponse non JSON */ }
      if (xhr.status === 401) message = 'Votre session a expiré. Connectez-vous puis réessayez. (HTTP 401)';
      if (xhr.status === 403) message = 'Vous n’êtes pas autorisé à envoyer ce média. (HTTP 403)';
      if (xhr.status === 413) message = 'La taille du fichier dépasse la limite autorisée. (HTTP 413)';
      reject(new Error(message));
    };
    xhr.timeout = 10 * 60 * 1000;
    xhr.send(body);
  });
}

async function putWithRetry(
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= RETRY_LIMIT; attempt += 1) {
    try {
      return await putWithProgress(url, headers, body, onProgress, signal);
    } catch (error) {
      lastError = error as Error;
      if (signal?.aborted || attempt === RETRY_LIMIT || /a expiré|HTTP 4\d\d|annulé|interdit|autoris[ée]|taille du fichier/.test(lastError.message)) break;
      await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastError ?? new Error('L’envoi a échoué.');
}

export async function uploadMedia(
  file: File,
  userId: string,
  kind: 'image' | 'video',
  context: MediaUploadContext,
): Promise<string> {
  assertFile(file, kind);
  const token = await getSessionToken(userId);
  const firstBytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const sessionStorageKey = await resumeStorageKey(file, userId, context, firstBytes);
  let multipartSession = readMultipartSession(sessionStorageKey);
  let prepared: PrepareResponse;
  if (multipartSession) {
    prepared = { ...multipartSession, multipart: true };
    try {
      const alreadyCompleted = await workerRequest<{ url: string }>('/v1/uploads/complete', token, { key: multipartSession.key });
      clearMultipartSession(sessionStorageKey);
      context.onProgress?.(100);
      return alreadyCompleted.url;
    } catch { /* objet absent ou multipart toujours ouvert : poursuivre la reprise */ }
  } else {
    prepared = await workerRequest<PrepareResponse>('/v1/uploads/prepare', token, {
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      firstBytes: toBase64(firstBytes),
      purpose: context.purpose,
      resourceId: context.resourceId ?? null,
    });
  }

  if (!prepared.multipart) {
    if (!WORKER_URL) throw new Error('Le service média R2 n’est pas configuré pour cette version de l’application.');
    const query = new URLSearchParams({ key: prepared.key, contentType: file.type, size: String(file.size) });
    await putWithRetry(`${WORKER_URL}/v1/uploads/object?${query}`, {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
    }, file, (loaded, total) => {
      context.onProgress?.(Math.round((loaded / Math.max(total, 1)) * 100));
    }, context.signal);
    const completed = await workerRequest<{ url: string }>('/v1/uploads/complete', token, { key: prepared.key });
    context.onProgress?.(100);
    return completed.url;
  }

  if (!prepared.uploadId || !prepared.partSize || !prepared.partCount
    || prepared.partSize !== 8 * 1024 * 1024 || prepared.partCount > 7
    || prepared.partCount !== Math.ceil(file.size / prepared.partSize)) {
    if (prepared.key && prepared.uploadId) {
      await workerRequest('/v1/uploads/abort', token, { key: prepared.key, uploadId: prepared.uploadId }).catch(() => undefined);
    }
    throw new Error('La session multipart est incomplète. Relancez l’envoi.');
  }
  multipartSession ??= {
    key: prepared.key,
    uploadId: prepared.uploadId,
    partSize: prepared.partSize,
    partCount: prepared.partCount,
    completedParts: [],
  };
  if (multipartSession.key !== prepared.key || multipartSession.uploadId !== prepared.uploadId
    || multipartSession.partSize !== prepared.partSize || multipartSession.partCount !== prepared.partCount) {
    throw new Error('La session de reprise multipart est incohérente. Relancez l’envoi.');
  }
  writeMultipartSession(sessionStorageKey, multipartSession);
  let totalLoaded = multipartSession.completedParts.reduce((sum, part) => {
    const start = (part.partNumber - 1) * multipartSession!.partSize;
    return sum + Math.max(0, Math.min(multipartSession!.partSize, file.size - start));
  }, 0);
  context.onProgress?.(Math.round((totalLoaded / file.size) * 100));
  try {
    for (let partNumber = 1; partNumber <= prepared.partCount; partNumber += 1) {
      if (context.signal?.aborted) throw new Error('Envoi annulé.');
      if (multipartSession.completedParts.some((part) => part.partNumber === partNumber)) continue;
      const start = (partNumber - 1) * prepared.partSize;
      const part = file.slice(start, Math.min(start + prepared.partSize, file.size));
      if (!WORKER_URL) throw new Error('Le service média R2 n’est pas configuré pour cette version de l’application.');
      const query = new URLSearchParams({ key: prepared.key, uploadId: prepared.uploadId, partNumber: String(partNumber) });
      const etag = await putWithRetry(`${WORKER_URL}/v1/uploads/part?${query}`, {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
      }, part, (loaded) => {
        context.onProgress?.(Math.round(((totalLoaded + loaded) / file.size) * 100));
      }, context.signal);
      if (!etag) throw new Error('R2 n’a pas renvoyé l’ETag de la partie. Relancez l’envoi.');
      multipartSession.completedParts = multipartSession.completedParts.filter((part) => part.partNumber !== partNumber);
      multipartSession.completedParts.push({ partNumber, etag });
      multipartSession.completedParts.sort((a, b) => a.partNumber - b.partNumber);
      writeMultipartSession(sessionStorageKey, multipartSession);
      totalLoaded += part.size;
    }
    if (context.signal?.aborted) throw new Error('Envoi annulé.');
    let completed: { url: string };
    try {
      completed = await workerRequest<{ url: string }>('/v1/uploads/complete', token, {
        key: prepared.key,
        uploadId: prepared.uploadId,
        parts: multipartSession.completedParts,
      });
    } catch (error) {
      try {
        completed = await workerRequest<{ url: string }>('/v1/uploads/complete', token, { key: prepared.key });
      } catch {
        throw error;
      }
    }
    clearMultipartSession(sessionStorageKey);
    context.onProgress?.(100);
    return completed.url;
  } catch (error) {
    if (context.signal?.aborted) {
      await workerRequest('/v1/uploads/abort', token, { key: prepared.key, uploadId: prepared.uploadId }).catch(() => undefined);
      clearMultipartSession(sessionStorageKey);
    }
    throw error;
  }
}

export async function removeR2Media(url: string): Promise<void> {
  if (!WORKER_URL || !url) return;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await workerRequest('/v1/media/delete', token, { url });
  } catch (error) {
    // La suppression de la ligne métier a déjà réussi; une erreur de R2 ne doit
    // ni la restaurer ni bloquer l’écran. Le Worker peut réessayer plus tard.
    console.warn('R2 media cleanup deferred:', (error as Error).message);
  }
}
