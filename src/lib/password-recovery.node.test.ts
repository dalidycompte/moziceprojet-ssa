import { describe, expect, it } from 'vitest';
import {
  buildPasswordResetRedirectTo,
  NATIVE_PASSWORD_RESET_REDIRECT,
  readRecoveryLinkIssue,
} from './password-recovery';

describe('password recovery helpers', () => {
  it('uses the public website redirect for native builds rather than the localhost origin', () => {
    expect(
      buildPasswordResetRedirectTo({
        isNative: true,
        origin: 'http://localhost',
        baseUrl: '/',
      }),
    ).toBe(NATIVE_PASSWORD_RESET_REDIRECT);
  });

  it('uses the current web origin and Vite base path for browser builds', () => {
    expect(
      buildPasswordResetRedirectTo({
        isNative: false,
        origin: 'https://dalidycompte.github.io',
        baseUrl: '/moziceprojet-ssa/',
      }),
    ).toBe('https://dalidycompte.github.io/moziceprojet-ssa/reset-password');
  });

  it('normalizes a web root base path without adding duplicate slashes', () => {
    expect(
      buildPasswordResetRedirectTo({
        isNative: false,
        origin: 'https://example.test/',
        baseUrl: '/',
      }),
    ).toBe('https://example.test/reset-password');
  });

  it('maps expired, invalid, and reused recovery-link errors to safe French messages', () => {
    expect(readRecoveryLinkIssue('?error_code=otp_expired')?.kind).toBe('expired');
    expect(readRecoveryLinkIssue('?error=access_denied&error_description=Invalid+link')?.kind).toBe('invalid');
    expect(readRecoveryLinkIssue('?error_description=This+link+has+already+been+used')?.kind).toBe('reused');
    expect(readRecoveryLinkIssue('?error_code=unknown_internal_error')?.message).not.toContain('unknown_internal_error');
  });

  it('ignores authorization codes, token fields, and ordinary query parameters', () => {
    expect(readRecoveryLinkIssue('?code=private-code&access_token=private-token&state=anything')).toBeNull();
    expect(readRecoveryLinkIssue('?code=private-code&error_code=otp_expired')?.kind).toBe('expired');
  });
});
