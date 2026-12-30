import { describe, expect, it } from 'vitest';
import {
  decodeSample,
  IMAGE_LIMIT,
  isAllowedOrigin,
  isUuid,
  matchesSignature,
  MIME_EXTENSIONS,
  normalizePurpose,
  parseGeneratedUploadKey,
  parseManagedMediaUrl,
  safeExtension,
  validateMultipartParts,
  VIDEO_LIMIT,
  MAX_MULTIPART_PARTS,
} from '../../../workers/media/validation';

const ownerId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const baseUrl = 'https://media.mozice.example/media';
const mediaKey = `owners/${ownerId}/listingImage/unlinked/${fileId}.jpg`;
const uploadKey = `owners/${ownerId}/listingImage/unlinked/upload/${fileId}.jpg`;

function base64(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes));
}

describe('media validation', () => {
  it('accepts UUID identifiers and rejects malformed resource IDs', () => {
    expect(isUuid(ownerId)).toBe(true);
    expect(isUuid('../secret')).toBe(false);
    expect(isUuid(null)).toBe(false);
  });

  it('accepts only known purpose values and MIME-to-extension pairs', () => {
    expect(normalizePurpose('listingImage')).toBe('listingImage');
    expect(() => normalizePurpose('admin')).toThrow();
    expect(safeExtension('photo.JPEG', 'image/jpeg')).toBe('jpg');
    expect(() => safeExtension('payload.exe', 'image/png')).toThrow();
    expect(MIME_EXTENSIONS['application/pdf']).toBeUndefined();
  });

  it('checks file signatures independently from declared MIME and extension', () => {
    const png = decodeSample(base64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(matchesSignature('image/png', png)).toBe(true);
    expect(matchesSignature('image/jpeg', png)).toBe(false);
    expect(() => decodeSample('not-base64!')).toThrow();
    expect(IMAGE_LIMIT).toBe(2 * 1024 * 1024);
    expect(VIDEO_LIMIT).toBe(50 * 1024 * 1024);
  });

  it('accepts only canonical generated keys and CDN URLs', () => {
    expect(parseGeneratedUploadKey(uploadKey)?.key).toBe(uploadKey);
    expect(parseGeneratedUploadKey(mediaKey)).toBeNull();
    expect(parseGeneratedUploadKey(`owners/${ownerId}/listingImage/../${fileId}.jpg`)).toBeNull();
    expect(parseGeneratedUploadKey(`owners/${ownerId}/listingImage/unlinked/${fileId}.exe`)).toBeNull();
    const url = `${baseUrl}/${mediaKey.split('/').map(encodeURIComponent).join('/')}`;
    expect(parseManagedMediaUrl(url, baseUrl)?.key).toBe(mediaKey);
    expect(parseManagedMediaUrl(`${url}?download=1`, baseUrl)).toBeNull();
    expect(parseManagedMediaUrl(url.replace('/unlinked/', '/%2e%2e/'), baseUrl)).toBeNull();
    expect(parseManagedMediaUrl(url.replace('https://', 'http://'), baseUrl)).toBeNull();
  });

  it('limits multipart completion to bounded consecutive parts with valid ETags', () => {
    const valid = [
      { partNumber: 1, etag: '"0123456789abcdef0123456789abcdef"' },
      { partNumber: 2, etag: 'abcdef0123456789abcdef0123456789' },
    ];
    expect(validateMultipartParts(valid)).toEqual([
      { partNumber: 1, etag: '0123456789abcdef0123456789abcdef' },
      { partNumber: 2, etag: 'abcdef0123456789abcdef0123456789' },
    ]);
    expect(validateMultipartParts([{ ...valid[0], partNumber: 2 }, valid[1]])).toBeNull();
    expect(validateMultipartParts([valid[0], { partNumber: 3, etag: valid[1].etag }])).toBeNull();
    expect(validateMultipartParts([{ partNumber: 1, etag: 'bad' }, valid[1]])).toBeNull();
    expect(validateMultipartParts(Array.from({ length: MAX_MULTIPART_PARTS + 1 }, (_, index) => ({
      partNumber: index + 1,
      etag: '0123456789abcdef0123456789abcdef',
    })))).toBeNull();
  });

  it('permits only an exact configured CORS origin, never a wildcard or prefix match', () => {
    const configured = 'https://mozice.example,https://www.mozice.example,http://localhost:5173';
    expect(isAllowedOrigin('https://mozice.example', configured)).toBe(true);
    expect(isAllowedOrigin('https://mozice.example.attacker.test', configured)).toBe(false);
    expect(isAllowedOrigin('https://mozice.example/', configured)).toBe(false);
    expect(isAllowedOrigin('https://mozice.example', '*')).toBe(false);
    expect(isAllowedOrigin(null, configured)).toBe(false);
  });
});
