export const NATIVE_PASSWORD_RESET_REDIRECT =
  'https://dalidycompte.github.io/moziceprojet-ssa/reset-password';

interface PasswordResetRedirectOptions {
  isNative: boolean;
  origin: string;
  baseUrl: string;
}

export function buildPasswordResetRedirectTo({ isNative, origin, baseUrl }: PasswordResetRedirectOptions): string {
  if (isNative) return NATIVE_PASSWORD_RESET_REDIRECT;

  const basePath = baseUrl.trim().replace(/^\/+|\/+$/g, '');
  const normalizedBasePath = basePath ? `/${basePath}/` : '/';
  return `${origin.replace(/\/+$/, '')}${normalizedBasePath}reset-password`;
}

export type RecoveryLinkIssueKind = 'expired' | 'invalid' | 'reused';

export interface RecoveryLinkIssue {
  kind: RecoveryLinkIssueKind;
  message: string;
}

const RECOVERY_LINK_MESSAGES: Record<RecoveryLinkIssueKind, string> = {
  expired: 'Ce lien de récupération a expiré. Demandez-en un nouveau pour continuer.',
  invalid: 'Ce lien de récupération est invalide. Demandez-en un nouveau pour continuer.',
  reused: 'Ce lien de récupération a déjà été utilisé. Demandez-en un nouveau pour continuer.',
};

/** Maps only safe Supabase error fields; code parameters and token fragments are never inspected. */
export function readRecoveryLinkIssue(search: string): RecoveryLinkIssue | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const safeErrorFields = ['error', 'error_code', 'error_description'];
  const values = safeErrorFields.map((field) => params.get(field) ?? '').filter(Boolean);
  if (values.length === 0) return null;

  const details = values.join(' ').toLowerCase();
  let kind: RecoveryLinkIssueKind = 'invalid';

  if (/reus|already[\s_-]+(?:been[\s_-]+)?used|has[\s_-]+been[\s_-]+used|(?:otp|token)_used/.test(details)) {
    kind = 'reused';
  } else if (/expir|(?:otp|flow_state)_expired/.test(details)) {
    kind = 'expired';
  }

  return { kind, message: RECOVERY_LINK_MESSAGES[kind] };
}
