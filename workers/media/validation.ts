export type Purpose =
  | 'listingImage'
  | 'listingVideo'
  | 'dishImage'
  | 'messageImage'
  | 'profileAvatar'
  | 'businessLogo'
  | 'businessBanner'
  | 'adminSettings';

export const PURPOSES: readonly Purpose[] = [
  'listingImage',
  'listingVideo',
  'dishImage',
  'messageImage',
  'profileAvatar',
  'businessLogo',
  'businessBanner',
  'adminSettings',
];

export const IMAGE_LIMIT = 2 * 1024 * 1024;
export const VIDEO_LIMIT = 50 * 1024 * 1024;
export const MULTIPART_THRESHOLD = 10 * 1024 * 1024;
export const PART_SIZE = 8 * 1024 * 1024;
export const PRESIGNED_TTL_SECONDS = 300;
export const MAX_MULTIPART_PARTS = Math.ceil(VIDEO_LIMIT / PART_SIZE);

export const MIME_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'video/quicktime': ['mov', 'qt'],
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FILE_UUID_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([a-z0-9]+)$/i;

function isSafeSegment(value: string): boolean {
  return value.length > 0
    && value.length <= 255
    && value !== '.'
    && value !== '..'
    && !/[\\/\u0000-\u001f\u007f]/u.test(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function normalizePurpose(value: unknown): Purpose {
  if (typeof value !== 'string' || !PURPOSES.includes(value as Purpose)) {
    throw new Error('Unsupported media purpose');
  }
  return value as Purpose;
}

export function safeExtension(fileName: unknown, contentType: unknown): string {
  if (typeof fileName !== 'string' || fileName.length < 1 || fileName.length > 255 || typeof contentType !== 'string') {
    throw new Error('Invalid file name or MIME type');
  }
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (!MIME_EXTENSIONS[contentType]?.includes(extension)) throw new Error('File extension does not match its MIME type');
  return extension === 'jpeg' ? 'jpg' : extension;
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return Array.from(bytes.slice(start, end), (byte) => String.fromCharCode(byte)).join('');
}

export function matchesSignature(type: string, bytes: Uint8Array): boolean {
  if (type === 'image/png') return bytes.length >= 8 && ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n';
  if (type === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/webp') return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP';
  if (type === 'video/webm') return bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (type === 'video/mp4') return bytes.length >= 12 && ascii(bytes, 4, 8) === 'ftyp';
  if (type === 'video/quicktime') return bytes.length >= 12 && ascii(bytes, 4, 8) === 'ftyp' && ascii(bytes, 8, 12) === 'qt  ';
  return false;
}

export function decodeSample(value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.length < 12 || value.length > 88 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error('A valid file signature sample is required');
  }
  const raw = atob(value);
  const bytes = Uint8Array.from(raw, (character) => character.charCodeAt(0));
  if (bytes.length < 8 || bytes.length > 64 || btoa(raw) !== value) throw new Error('Invalid file signature sample');
  return bytes;
}

function decodeCanonicalPath(pathname: string, prefix: string): string[] | null {
  if (!pathname.startsWith(prefix)) return null;
  const encoded = pathname.slice(prefix.length).split('/');
  if (!encoded.length || encoded.some((part) => !part)) return null;
  const decoded: string[] = [];
  for (const part of encoded) {
    let value: string;
    try {
      value = decodeURIComponent(part);
    } catch {
      return null;
    }
    if (!isSafeSegment(value) || encodeURIComponent(value) !== part) return null;
    decoded.push(value);
  }
  return decoded;
}

export interface ManagedMediaPath {
  key: string;
  ownerId: string;
  purposeOrBucket: string;
  segments: string[];
}

/** Parse only canonical HTTPS URLs on the configured CDN; reject query/hash and encoded separators. */
export function parseManagedMediaUrl(rawUrl: unknown, rawBase: unknown): ManagedMediaPath | null {
  if (typeof rawUrl !== 'string' || typeof rawBase !== 'string') return null;
  let url: URL;
  let base: URL;
  try {
    url = new URL(rawUrl);
    base = new URL(rawBase);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || base.protocol !== 'https:' || url.username || url.password || base.username || base.password) return null;
  if (url.origin !== base.origin || url.search || url.hash) return null;
  const basePath = base.pathname.replace(/\/+$/, '');
  const relativePrefix = `${basePath}/`;
  const segments = decodeCanonicalPath(url.pathname, relativePrefix);
  if (!segments || segments.length < 4 || segments[0] !== 'owners') return null;
  const ownerId = segments[1];
  if (ownerId !== 'unassigned' && !isUuid(ownerId)) return null;

  const purposeOrBucket = segments[2];
  if (purposeOrBucket === 'images' || purposeOrBucket === 'videos') {
    if (segments.length < 4) return null;
  } else {
    if (!PURPOSES.includes(purposeOrBucket as Purpose) || segments.length !== 5) return null;
    if (segments[3] !== 'unlinked' && !isUuid(segments[3])) return null;
    const match = FILE_UUID_PATTERN.exec(segments[4]);
    if (!match || !Object.values(MIME_EXTENSIONS).some((extensions) => extensions.includes(match[2].toLowerCase()))) return null;
  }

  return { key: segments.join('/'), ownerId, purposeOrBucket, segments };
}

/** Strictly validate keys generated by /uploads/prepare before signing multipart URLs or completing uploads. */
export function parseGeneratedUploadKey(rawKey: unknown): ManagedMediaPath | null {
  if (typeof rawKey !== 'string') return null;
  const segments = rawKey.split('/');
  if (segments.length !== 6 || segments.some((part) => !isSafeSegment(part))) return null;
  if (segments[0] !== 'owners' || !isUuid(segments[1]) || !PURPOSES.includes(segments[2] as Purpose) || segments[4] !== 'upload') return null;
  if (segments[3] !== 'unlinked' && !isUuid(segments[3])) return null;
  const match = FILE_UUID_PATTERN.exec(segments[5]);
  if (!match || !Object.values(MIME_EXTENSIONS).some((extensions) => extensions.includes(match[2].toLowerCase()))) return null;
  return { key: segments.join('/'), ownerId: segments[1], purposeOrBucket: segments[2], segments };
}

export function isAllowedOrigin(origin: unknown, configuredOrigins: unknown): origin is string {
  if (typeof origin !== 'string' || !origin || typeof configuredOrigins !== 'string') return false;
  let parsed: URL;
  try { parsed = new URL(origin); } catch { return false; }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.origin !== origin || parsed.username || parsed.password) return false;
  return configuredOrigins.split(',').some((value) => value.trim() === origin);
}

export interface MultipartPart {
  partNumber: number;
  etag: string;
}

export function validateMultipartParts(value: unknown): MultipartPart[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_MULTIPART_PARTS) return null;
  const parts: MultipartPart[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const part = item as { partNumber?: unknown; etag?: unknown };
    const etag = typeof part.etag === 'string' ? part.etag.replace(/^"|"$/g, '') : '';
    if (!Number.isInteger(part.partNumber) || (part.partNumber as number) < 1
      || (part.partNumber as number) > MAX_MULTIPART_PARTS || !/^[a-f0-9-]{8,128}$/i.test(etag)) return null;
    parts.push({ partNumber: part.partNumber as number, etag });
  }
  parts.sort((a, b) => a.partNumber - b.partNumber);
  if (parts.some((part, index) => part.partNumber !== index + 1)) return null;
  return parts;
}
