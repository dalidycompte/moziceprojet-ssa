import { Capacitor } from '@capacitor/core';
import type { User } from '@supabase/supabase-js';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '@/db/supabase';
import { buildPasswordResetRedirectTo } from '@/lib/password-recovery';
import { fetchProfile } from '@/services/api';
import type { AccountType, Profile } from '@/types/types';

const LOCK_KEY = 'mozice23_login_attempts';
const MAX_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

let passwordRecoveryDetected = false;
const passwordRecoverySubscribers = new Set<(isRecovery: boolean) => void>();

function publishPasswordRecoveryState(isRecovery: boolean) {
  passwordRecoveryDetected = isRecovery;
  for (const subscriber of passwordRecoverySubscribers) subscriber(isRecovery);
}

// Inscrire ce listener au niveau du module, avant que le composant ne monte :
// l'échange PKCE peut terminer pendant la restauration initiale de session.
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') publishPasswordRecoveryState(true);
  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') publishPasswordRecoveryState(false);
});

function subscribeToPasswordRecovery(listener: (isRecovery: boolean) => void) {
  passwordRecoverySubscribers.add(listener);
  listener(passwordRecoveryDetected);
  return () => passwordRecoverySubscribers.delete(listener);
}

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
  isPasswordRecovery: boolean;
  isAdmin: boolean;
  isPro: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (payload: SignUpPayload) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  completeSecuritySetup: (input: {
    question: string;
    answer: string;
    phrase: string;
  }) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  finishPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const profileLoadedForRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribeRecovery = subscribeToPasswordRecovery(setIsPasswordRecovery);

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
      unsubscribeRecovery();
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

      // Unicité du numéro de téléphone : un numéro déjà enregistré sur un
      // compte existant est refusé (comparaison sur les chiffres uniquement,
      // indicatif pays inclus). Si le compte lié à ce numéro a été supprimé
      // définitivement par l'administrateur, sa ligne profil a disparu et le
      // numéro redevient libre. La contrainte unique en base
      // (profiles_phone_digits_unique) garantit ce refus même en cas de
      // formats différents ou d'inscriptions simultanées.
      const phoneDigits = (payload.phone ?? '').replace(/[^\d]/g, '');
      const normalizedPhone = phoneDigits
        ? `${(payload.phone ?? '').trim().startsWith('+') ? '+' : ''}${phoneDigits}`
        : payload.phone;
      if (phoneDigits) {
        const { data: phoneOwners, error: phoneLookupError } = await supabase
          .from('profiles')
          .select('id, phone')
          .not('phone', 'is', null)
          .limit(500);
        if (phoneLookupError) throw phoneLookupError;
        const phoneTaken = (phoneOwners ?? []).some(
          (row) => (row.phone ?? '').replace(/[^\d]/g, '') === phoneDigits,
        );
        if (phoneTaken) {
          throw new Error(
            'Ce numéro de téléphone est déjà enregistré sur un compte Mozice. Connectez-vous avec ce compte ou utilisez un autre numéro.',
          );
        }
      }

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
            phone: normalizedPhone,
            country_code: payload.countryCode,
          })
          .eq('id', userId);
        if (profileError) {
          // Filet de sécurité si le numéro a été pris entre le contrôle
          // ci-dessus et l'enregistrement du profil (contrainte unique).
          if (profileError.code === '23505') {
            throw new Error(
              'Ce numéro de téléphone est déjà enregistré sur un compte Mozice. Connectez-vous avec ce compte ou utilisez un autre numéro.',
            );
          }
          console.error('Profile completion failed', profileError.message);
        }

        // Question + réponses secrètes enregistrées en une seule
        // transaction serveur (bcrypt salé, coût 12) : le navigateur
        // n'envoie jamais d'empreinte et ne la reçoit jamais.
        // Si cet enregistrement échoue, l'inscription n'est PAS
        // confirmée : l'utilisateur peut réessayer immédiatement
        // (le compte existe déjà, on ne le recrée pas) via
        // completeSecuritySetup, sans compte partiellement configuré.
        const { error: secretError } = await supabase.rpc('complete_signup_secrets' as never, {
          p_question: payload.secretQuestion,
          p_answer: payload.secretAnswer,
          p_phrase: payload.secretPhrase,
        } as never);
        if (secretError) {
          throw new Error(
            `Votre compte a été créé, mais vos informations de sécurité n'ont pas pu être enregistrées (${secretError.message}). ` +
              `Reconnectez-vous avec votre e-mail et votre mot de passe, puis terminez la configuration de sécurité depuis votre espace.`,
          );
        }
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  }, []);

  /**
   * Reprise sécurisée : termine l'enregistrement des informations de
   * sécurité pour un compte déjà créé (par exemple si l'étape a
   * échoué pendant l'inscription). Aucun secret n'est journalisé.
   */
  const completeSecuritySetup = useCallback(
    async (input: { question: string; answer: string; phrase: string }) => {
      try {
        const { error } = await supabase.rpc('complete_signup_secrets' as never, {
          p_question: input.question,
          p_answer: input.answer,
          p_phrase: input.phrase,
        } as never);
        if (error) throw error;
        return { error: null };
      } catch (error) {
        return { error: error as Error };
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: buildPasswordResetRedirectTo({
          isNative: Capacitor.isNativePlatform(),
          origin: window.location.origin,
          baseUrl: import.meta.env.BASE_URL,
        }),
      });
      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  }, []);

  const finishPasswordRecovery = useCallback(() => {
    publishPasswordRecoveryState(false);
  }, []);

  const value: AuthContextType = {
    user,
    profile,
    // `loading` couvre la restauration de session ET le chargement du profil
    // (y compris après une connexion). Les gardes attendent donc toujours que
    // le profil soit connu — ou confirmé absent — avant de rediriger.
    loading: loading || profileLoading,
    isPasswordRecovery,
    isAdmin: profile?.role === 'admin',
    isPro: Boolean(profile?.account_type) || profile?.role === 'admin',
    signIn,
    signUp,
    signOut,
    completeSecuritySetup,
    refreshProfile,
    resetPassword,
    finishPasswordRecovery,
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
