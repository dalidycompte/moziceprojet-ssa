import type { User } from '@supabase/supabase-js';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '@/db/supabase';
import { fetchProfile } from '@/services/api';
import type { AccountType, Profile } from '@/types/types';

const LOCK_KEY = 'mozice23_login_attempts';
const MAX_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

interface AttemptRecord {
  count: number;
  firstAt: number;
}

function readAttempts(): AttemptRecord {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (!raw) return { count: 0, firstAt: Date.now() };
    const parsed = JSON.parse(raw) as AttemptRecord;
    if (Date.now() - parsed.firstAt > LOCK_WINDOW_MS) return { count: 0, firstAt: Date.now() };
    return parsed;
  } catch {
    return { count: 0, firstAt: Date.now() };
  }
}

function registerFailure() {
  const current = readAttempts();
  localStorage.setItem(LOCK_KEY, JSON.stringify({ count: current.count + 1, firstAt: current.firstAt }));
}

function clearFailures() {
  localStorage.removeItem(LOCK_KEY);
}

export interface SignUpPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  username: string;
  city: string;
  countryCode: string;
  phone: string;
  accountType: AccountType;
  secretQuestion: string;
  secretAnswer: string;
  secretPhrase: string;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isAdmin: boolean;
  isPro: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (payload: SignUpPayload) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function hashSecret(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const profileLoadedForRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    // Le chargement ne se termine qu'une fois la session restaurée ET le profil
    // connu (ou confirmé absent). Sinon, après une actualisation, les gardes de
    // routes voient un profil encore vide et redirigent à tort vers l'inscription.
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!active) return;
        const currentUser = session?.user ?? null;
        setUser(currentUser);
        if (!currentUser) {
          setProfile(null);
          return;
        }
        try {
          const currentProfile = await fetchProfile(currentUser.id);
          if (active) {
            profileLoadedForRef.current = currentUser.id;
            setProfile(currentProfile);
          }
        } catch (error) {
          console.error('Profile load failed', (error as Error).message);
        }
      } catch (error) {
        console.error('Session restoration failed', (error as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session?.user) setProfile(null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      profileLoadedForRef.current = null;
      setProfileLoading(false);
      return;
    }
    // Pendant le chargement initial, le premier effet s'occupe déjà du profil :
    // on évite une double requête et un état « profil vide » transitoire.
    if (loading) return;
    // Profil déjà connu pour cet utilisateur (chargement initial ou refresh
    // de token) : ne pas recharger, et surtout ne pas rester en chargement.
    if (profileLoadedForRef.current === user.id) return;
    let active = true;
    setProfileLoading(true);
    fetchProfile(user.id)
      .then((data) => {
        if (active) {
          profileLoadedForRef.current = user.id;
          setProfile(data);
        }
      })
      .catch((error: Error) => {
        console.error('Profile load failed', error.message);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, loading]);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const data = await fetchProfile(user.id);
    profileLoadedForRef.current = user.id;
    setProfile(data);
  }, [user]);

  const signIn = useCallback(async (email: string, password: string) => {
    const attempts = readAttempts();
    if (attempts.count >= MAX_ATTEMPTS) {
      const minutes = Math.ceil((LOCK_WINDOW_MS - (Date.now() - attempts.firstAt)) / 60000);
      return { error: new Error(`Trop de tentatives. Réessayez dans ${minutes} minute(s).`) };
    }
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) {
        registerFailure();
        throw error;
      }
      clearFailures();
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  }, []);

  const signUp = useCallback(async (payload: SignUpPayload) => {
    try {
      const email = payload.email.trim().toLowerCase();
      const username = payload.username.trim().replace(/\s+/g, ' ');
      const usernameKey = username
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', usernameKey)
        .maybeSingle();
      if (existing) {
        throw new Error("Ce nom d'utilisateur est déjà utilisé.");
      }

      const [answerHash, phraseHash] = await Promise.all([
        hashSecret(payload.secretAnswer),
        hashSecret(payload.secretPhrase),
      ]);

      const { data, error } = await supabase.auth.signUp({
        email,
        password: payload.password,
        options: {
          data: {
            first_name: payload.firstName,
            last_name: payload.lastName,
            username,
            city: payload.city,
            country_code: payload.countryCode,
            account_type: payload.accountType,
          },
        },
      });
      if (error) throw error;

      // Aucune confirmation e-mail : le compte est utilisable immédiatement.
      // Si le projet ne renvoie pas de session malgré tout, on se connecte
      // aussitôt avec les identifiants fournis pour ouvrir l'espace pro.
      let userId = data.user?.id ?? null;
      if (!data.session) {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password: payload.password,
        });
        if (signInError) throw signInError;
        userId = signInData.user?.id ?? userId;
      }

      // Confirmation e-mail supprimée : on active le compte côté serveur
      // (Edge Function) pour qu'aucune vérification par e-mail ne soit
      // jamais requise, même si le projet Auth l'exige encore en interne.
      // Un échec ici ne bloque pas l'inscription déjà réussie.
      try {
        await supabase.functions.invoke('activate-account', { body: {} });
      } catch (activationError) {
        console.warn('Activation immédiate du compte non appliquée', (activationError as Error).message);
      }

      if (userId) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            phone: payload.phone,
            country_code: payload.countryCode,
            secret_question: payload.secretQuestion,
            secret_answer_hash: answerHash,
            secret_phrase_hash: phraseHash,
          })
          .eq('id', userId);
        if (profileError) console.error('Profile completion failed', profileError.message);
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password`,
      });
      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  }, []);

  const value: AuthContextType = {
    user,
    profile,
    // `loading` couvre la restauration de session ET le chargement du profil
    // (y compris après une connexion). Les gardes attendent donc toujours que
    // le profil soit connu — ou confirmé absent — avant de rediriger.
    loading: loading || profileLoading,
    isAdmin: profile?.role === 'admin',
    isPro: Boolean(profile?.account_type) || profile?.role === 'admin',
    signIn,
    signUp,
    signOut,
    refreshProfile,
    resetPassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
