import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/db/supabase';
import { COUNTRIES, type CountryOption, DEFAULT_COUNTRY_CODE, getCountry } from '@/lib/countries';

const COUNTRY_STORAGE_KEY = 'mozice-country-choice-v1';
const VISITOR_STORAGE_KEY = 'mozice-visitor-id-v1';
const CACHE_TTL = 14 * 24 * 60 * 60 * 1000;
interface CountryChoice { code: string; manual: boolean; savedAt: number }
interface CountryContextValue {
  countryCode: string;
  country: CountryOption;
  countryLoading: boolean;
  setCountryCode: (code: string) => void;
}
const CountryContext = createContext<CountryContextValue | null>(null);

function readChoice(): CountryChoice | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(COUNTRY_STORAGE_KEY) ?? 'null') as CountryChoice | null;
    // Un ancien cache peut contenir un code hors liste (ex. pays par défaut
    // écrit avant la correction de la détection) : on l'ignore plutôt que
    // de bloquer le filtrage sur un pays fantaisiste pendant 14 jours.
    if (parsed && !COUNTRIES.some((country) => country.code === parsed.code)) return null;
    return parsed;
  } catch { return null; }
}
function writeChoice(choice: CountryChoice) {
  try { localStorage.setItem(COUNTRY_STORAGE_KEY, JSON.stringify(choice)); } catch { /* storage can be disabled */ }
}
function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_STORAGE_KEY, id);
    }
    return id;
  } catch { return crypto.randomUUID(); }
}

function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && COUNTRIES.some((country) => country.code === code) ? code : null;
}

function localeCountryCode(): string | null {
  const locale = typeof navigator === 'undefined' ? '' : navigator.language;
  return normalizeCountryCode(locale.match(/[-_]([A-Z]{2})$/i)?.[1]);
}

interface GeoIpProvider {
  url: string;
  /** Extrait le code pays ISO brut de la réponse, ou null si le format est inattendu. */
  extract: (body: unknown) => string | null;
}

const traceExtract = (body: unknown): string | null => {
  if (typeof body !== 'string') return null;
  const line = body.split('\n').find((entry) => entry.startsWith('loc='));
  return line ? line.slice('loc='.length).trim() : null;
};

/**
 * Cascade de services GeoIP gratuits, du plus fiable au moins fiable.
 *
 * L'ancien code n'interrogeait que ipapi.co, qui répond aujourd'hui une page
 * de contrôle anti-robot (Cloudflare) aux navigateurs : la détection échouait
 * silencieusement et tout le monde retombait sur le pays par défaut (CG).
 * Chaque service est interrogé avec un court délai ; le premier qui renvoie
 * un pays pris en charge par Mozice (53 pays africains) gagne. Mozice
 * n'envoie ni ne conserve jamais l'adresse IP : le service lit l'IP de la
 * requête entrante et ne renvoie que le pays.
 */
const GEOIP_PROVIDERS: GeoIpProvider[] = [
  {
    url: 'https://www.cloudflare.com/cdn-cgi/trace',
    extract: traceExtract,
  },
  {
    url: 'https://api.country.is/',
    extract: (body) => (body && typeof body === 'object' ? normalizeCountryCode((body as { country?: unknown }).country) : null),
  },
  {
    url: 'https://ipwho.is/',
    extract: (body) => {
      if (!body || typeof body !== 'object') return null;
      const data = body as { success?: unknown; country_code?: unknown };
      return data.success === false ? null : normalizeCountryCode(data.country_code);
    },
  },
  {
    url: 'https://ipapi.co/json/',
    extract: (body) => (body && typeof body === 'object' ? normalizeCountryCode((body as { country_code?: unknown }).country_code) : null),
  },
];

/**
 * Détecte le pays du visiteur à partir de son adresse IP.
 * Retourne null si aucun service GeoIP ne répond (réseau coupé, blocage…) :
 * l'appelant conserve alors le pays déjà connu ou le pays par défaut,
 * sans écraser une valeur fiable avec une supposition.
 */
export async function detectCountryByIp(): Promise<string | null> {
  for (const provider of GEOIP_PROVIDERS) {
    try {
      const response = await fetch(provider.url, { headers: { Accept: 'application/json, text/plain' }, signal: AbortSignal.timeout(3500) });
      if (!response.ok) continue;
      const body: unknown = provider.url.endsWith('/trace') ? await response.text() : await response.json();
      const code = normalizeCountryCode(provider.extract(body));
      if (code) return code;
    } catch { /* service suivant */ }
  }
  return localeCountryCode();
}

export function CountryProvider({ children }: { children: ReactNode }) {
  const [countryCode, setCountryCodeState] = useState(() => readChoice()?.code ?? DEFAULT_COUNTRY_CODE);
  const [countryLoading, setCountryLoading] = useState(true);
  // Pays pour lequel le profil de l'utilisateur connecté a déjà été aligné
  // pendant cette session : évite une écriture en base à chaque rendu.
  const profileSyncedForRef = useRef<string | null>(null);

  useEffect(() => {
    const current = readChoice();
    if (current?.manual) {
      setCountryCodeState(current.code);
      setCountryLoading(false);
      return;
    }
    if (current && Date.now() - current.savedAt < CACHE_TTL) {
      setCountryCodeState(current.code);
      setCountryLoading(false);
      // Le cache peut dater d'avant la correction du service GeoIP (ex.
      // « Congo » écrit par défaut partout) : on re-détecte en arrière-plan
      // et on ne remplace le pays affiché que si la nouvelle détection
      // trouve un pays différent et fiable.
      let active = true;
      void detectCountryByIp().then((code) => {
        if (!active || !code || code === current.code) return;
        writeChoice({ code, manual: false, savedAt: Date.now() });
        setCountryCodeState(code);
      });
      return () => { active = false; };
    }
    let active = true;
    void detectCountryByIp().then((code) => {
      if (!active) return;
      if (code) {
        writeChoice({ code, manual: false, savedAt: Date.now() });
        setCountryCodeState(code);
      }
      setCountryLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (countryLoading || !countryCode) return;
    void supabase.rpc('record_visitor_country', { p_country_code: countryCode, p_visitor_id: visitorId() })
      .then(({ error }) => { if (error) console.warn('Statistique de fréquentation non enregistrée', error.message); });
  }, [countryCode, countryLoading]);

  // Utilisateur connecté : son pays de profil suit le pays détecté (ou
  // choisi manuellement) dès qu'il change — visiteur détecté à l'inscription,
  // puis pays réel lors des connexions suivantes, voyage ou VPN inclus.
  // Le pays choisi manuellement dans l'application est respecté : l'état
  // local `manual` est prioritaire, on ne fait que le recopier en base.
  useEffect(() => {
    if (countryLoading || !countryCode) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const userId = data.user?.id;
      if (cancelled || !userId) return;
      const syncKey = `${userId}:${countryCode}`;
      if (profileSyncedForRef.current === syncKey) return;
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('country_code')
        .eq('id', userId)
        .maybeSingle();
      if (cancelled || error || !profile || profile.country_code === countryCode) return;
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ country_code: countryCode })
        .eq('id', userId);
      if (!cancelled && !updateError) profileSyncedForRef.current = syncKey;
    })();
    return () => { cancelled = true; };
  }, [countryCode, countryLoading]);

  const setCountryCode = useCallback((code: string) => {
    const nextCode = normalizeCountryCode(code);
    if (!nextCode) return;
    const next = { code: nextCode, manual: true, savedAt: Date.now() };
    setCountryCodeState(nextCode);
    setCountryLoading(false);
    writeChoice(next);
  }, []);

  const value = useMemo(() => ({ countryCode, country: getCountry(countryCode), countryLoading, setCountryCode }), [countryCode, countryLoading, setCountryCode]);
  return <CountryContext.Provider value={value}>{children}</CountryContext.Provider>;
}

export function useCountryLocation() {
  const context = useContext(CountryContext);
  if (!context) throw new Error('useCountryLocation must be used within CountryProvider');
  return context;
}
