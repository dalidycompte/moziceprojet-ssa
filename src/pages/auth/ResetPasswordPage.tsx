import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/db/supabase';
import { readRecoveryLinkIssue } from '@/lib/password-recovery';

const SUCCESS_REDIRECT_DELAY_MS = 2500;

export default function ResetPasswordPage() {
  const { user, loading, isPasswordRecovery, finishPasswordRecovery } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const linkIssue = readRecoveryLinkIssue(window.location.search);

  useEffect(() => {
    if (!succeeded) return;
    const timeout = window.setTimeout(() => navigate('/', { replace: true }), SUCCESS_REDIRECT_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [navigate, succeeded]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !user || !isPasswordRecovery || linkIssue) return;
    setFormError(null);

    if (password.length < 8) {
      setFormError('Choisissez un mot de passe d’au moins 8 caractères.');
      return;
    }
    if (password !== confirm) {
      setFormError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFormError('Le mot de passe n’a pas pu être modifié. Réessayez ou demandez un nouveau lien.');
        return;
      }
      setSucceeded(true);
      finishPasswordRecovery();
      toast.success('Mot de passe modifié.');
    } catch {
      setFormError('Le mot de passe n’a pas pu être modifié. Réessayez ou demandez un nouveau lien.');
    } finally {
      setSubmitting(false);
    }
  }

  const recoveryReady = !loading && Boolean(user) && isPasswordRecovery && !linkIssue;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Link to="/" className="mb-6" aria-label="Mozice — accueil"><BrandLogo className="h-10" /></Link>
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6">
        <h1 className="mb-4 text-center font-heading text-2xl font-extrabold">Nouveau mot de passe</h1>

        {succeeded ? (
          <div className="space-y-4 text-center" role="status" aria-live="polite">
            <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
            <h2 className="font-semibold">Mot de passe modifié</h2>
            <p className="text-sm text-muted-foreground">Votre mot de passe a été mis à jour. Redirection en cours…</p>
            <Button type="button" className="w-full" onClick={() => navigate('/', { replace: true })}>
              Continuer
            </Button>
          </div>
        ) : linkIssue ? (
          <div className="space-y-4">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>
                {linkIssue.kind === 'expired' ? 'Lien expiré' : linkIssue.kind === 'reused' ? 'Lien déjà utilisé' : 'Lien invalide'}
              </AlertTitle>
              <AlertDescription>{linkIssue.message}</AlertDescription>
            </Alert>
            <Link to="/forgot-password" className="block text-center text-sm font-medium text-primary underline">
              Demander un nouveau lien
            </Link>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 py-5 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Vérification du lien de récupération…
          </div>
        ) : recoveryReady ? (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {formError ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="new-password">Nouveau mot de passe</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={submitting}
                required
                aria-invalid={Boolean(formError)}
              />
              <p className="text-xs text-muted-foreground">Au moins 8 caractères.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirmer le nouveau mot de passe</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                disabled={submitting}
                required
                aria-invalid={Boolean(formError && password !== confirm)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? (
                <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Mise à jour…</>
              ) : (
                <><KeyRound className="h-4 w-4" aria-hidden="true" /> Enregistrer le mot de passe</>
              )}
            </Button>
          </form>
        ) : (
          <div className="space-y-3 text-center">
            <p className="text-sm text-muted-foreground">
              Pour choisir un nouveau mot de passe, ouvrez le lien de récupération reçu par e-mail.
            </p>
            <Link to="/forgot-password" className="inline-block text-sm font-medium text-primary underline">
              Demander un nouveau lien
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
