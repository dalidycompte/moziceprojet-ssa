import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, MessageSquare, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

const REASSURANCE = [
  { icon: ShieldCheck, label: 'Connexion sécurisée' },
  { icon: Lock, label: 'Données chiffrées' },
  { icon: MessageSquare, label: 'Support 7j/7' },
];

export default function LoginPage() {
  const { signIn, user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from;

  const destination = useMemo(() => {
    if (from && from !== '/login' && from !== '/register' && from !== '/forgot-password') return from;
    if (profile?.role === 'admin') return '/admin';
    if (profile?.account_type) return '/pro';
    return '/';
  }, [from, profile]);

  /* Redirection dès qu'une session existe (déjà connecté ou connexion qui vient d'aboutir). */
  useEffect(() => {
    if (loading || !user) return;
    if (profile) {
      navigate(destination, { replace: true });
      return;
    }
    const timer = window.setTimeout(() => navigate(destination, { replace: true }), 1600);
    return () => window.clearTimeout(timer);
  }, [loading, user, profile, destination, navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const value = email.trim();
    if (!value) {
      setError('Veuillez saisir votre adresse e-mail.');
      return;
    }
    if (!EMAIL_RE.test(value)) {
      setError('Adresse e-mail invalide.');
      return;
    }
    if (!password) {
      setError('Veuillez saisir votre mot de passe.');
      return;
    }

    setSubmitting(true);
    const { error: signInError } = await signIn(value, password);

    if (signInError) {
      setSubmitting(false);
      setError(signInError.message);
      toast.error(signInError.message);
      return;
    }

    toast.success('Connexion réussie. Redirection en cours…');
  }

  return (
    <div className="auth-canvas flex min-h-screen flex-col items-center justify-center px-4 py-10 md:py-14">
      <Link to="/" className="mb-6 flex w-fit items-center md:mb-8" aria-label="Mozice — accueil">
        <BrandLogo className="h-10 md:h-12" />
      </Link>

      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-hover md:p-8">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />

        <div className="flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground md:text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            Espace professionnel
          </span>
        </div>

        <h1 className="mt-4 text-center font-heading text-2xl font-extrabold tracking-tight text-balance md:text-3xl">
          Connexion
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-center text-sm text-pretty leading-relaxed text-muted-foreground">
          Accédez à votre tableau de bord pour gérer vos annonces et vos clients.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4 md:mt-7" noValidate>
          {error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="login-email">
              Adresse e-mail <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                inputMode="email"
                placeholder="vous@etablissement.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-12 pl-10"
                disabled={submitting}
                aria-invalid={Boolean(error)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="login-password">Mot de passe</Label>
              <Link
                to="/forgot-password"
                className="shrink-0 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Mot de passe oublié ?
              </Link>
            </div>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Votre mot de passe"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="min-h-12 pl-10 pr-12"
                disabled={submitting}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                aria-pressed={showPassword}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <Button type="submit" className="min-h-12 w-full gap-2 text-base" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Connexion…
              </>
            ) : (
              <>
                Se connecter
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground">
          {REASSURANCE.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5">
              <item.icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Pas encore de compte ?{' '}
        <Link to="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
          Inscription professionnelle
        </Link>
      </p>

      <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-muted-foreground">
        <Link to="/pricing" className="underline-offset-4 hover:text-foreground hover:underline">
          Découvrir nos tarifs
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/" className="underline-offset-4 hover:text-foreground hover:underline">
          Retour au site public
        </Link>
      </p>
    </div>
  );
}
