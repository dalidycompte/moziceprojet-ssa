import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/db/supabase';
import { COUNTRIES, type CountryOption, DEFAULT_COUNTRY_CODE, getCountry } from '@/lib/countries';
import { updateProfile } from '@/services/api';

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
  try { return JSON.parse(localStorage.getItem(COUNTRY_STORAGE_KEY) ?? 'null') as CountryChoice | null; }
  catch { return null; }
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

/** Uses a GeoIP provider only to obtain the country; Mozice never sends or stores a raw IP itself. */
export async function detectCountryByIp(): Promise<string> {
  try {
    const response = await fetch('https://ipapi.co/json/', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4500) });
    if (response.ok) {
      const data = await response.json() as { country_code?: string };
      const code = data.country_code?.toUpperCase();
      if (code && COUNTRIES.some((country) => country.code === code)) return code;
    }
  } catch { /* GeoIP may be unavailable; use a locale hint, then the default. */ }
  const locale = typeof navigator === 'undefined' ? '' : navigator.language;
  const region = locale.match(/[-_]([A-Z]{2})$/i)?.[1]?.toUpperCase();
  return region && COUNTRIES.some((country) => country.code === region) ? region : DEFAULT_COUNTRY_CODE;
}

export function CountryProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const [choice, setChoice] = useState<CountryChoice | null>(() => readChoice());
  const [countryCode, setCountryCodeState] = useState(() => readChoice()?.code ?? profile?.country_code ?? DEFAULT_COUNTRY_CODE);
  const [countryLoading, setCountryLoading] = useState(true);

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
      return;
    }
    let active = true;
    void detectCountryByIp().then((code) => {
      if (!active) return;
      const next = { code, manual: false, savedAt: Date.now() };
      writeChoice(next);
      setChoice(next);
      setCountryCodeState(code);
      setCountryLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (profile?.country_code && !choice?.manual && profile.country_code !== countryCode) {
      setCountryCodeState(profile.country_code);
      const next = { code: profile.country_code, manual: false, savedAt: Date.now() };
      writeChoice(next);
      setChoice(next);
    }
  }, [profile?.country_code, choice?.manual, countryCode]);

  useEffect(() => {
    if (!user || !countryCode || profile?.country_code === countryCode) return;
    void updateProfile(user.id, { country_code: countryCode }).catch((error) => console.warn('Pays du profil non synchronisé', error));
  }, [user?.id, countryCode, profile?.country_code]);

  useEffect(() => {
    if (countryLoading || !countryCode) return;
    void supabase.rpc('record_visitor_country', { p_country_code: countryCode, p_visitor_id: visitorId() })
      .then(({ error }) => { if (error) console.warn('Statistique de fréquentation non enregistrée', error.message); });
  }, [countryCode, countryLoading, user?.id]);

  const setCountryCode = useCallback((code: string) => {
    const nextCode = code.toUpperCase();
    if (!COUNTRIES.some((country) => country.code === nextCode)) return;
    const next = { code: nextCode, manual: true, savedAt: Date.now() };
    setChoice(next);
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
