const VISITOR_KEY = 'mozice23_visitor_id';
const VISITOR_NAME_KEY = 'mozice23_visitor_name';
const VISITOR_GENDER_KEY = 'mozice23_visitor_gender';

export type VisitorGender = 'femme' | 'homme';

function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Jeton anonyme stocké localement : permet de retrouver les mentions J'aime
 * et les commentaires d'un visiteur sans exiger la création d'un compte.
 */
export function getVisitorId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = randomId();
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return 'anonymous';
  }
}

export function getVisitorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(VISITOR_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setVisitorName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VISITOR_NAME_KEY, name.slice(0, 40));
  } catch {
    /* stockage indisponible : le nom reste facultatif */
  }
}

/** Genre choisi par le visiteur pour l'avatar de ses commentaires. */
export function getVisitorGender(): VisitorGender | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(VISITOR_GENDER_KEY);
    return value === 'femme' || value === 'homme' ? value : null;
  } catch {
    return null;
  }
}

export function setVisitorGender(gender: VisitorGender | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (gender === 'femme' || gender === 'homme') {
      window.localStorage.setItem(VISITOR_GENDER_KEY, gender);
    } else {
      window.localStorage.removeItem(VISITOR_GENDER_KEY);
    }
  } catch {
    /* stockage indisponible : le genre ne sera pas mémorisé */
  }
}
