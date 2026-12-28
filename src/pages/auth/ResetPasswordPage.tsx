import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/db/supabase';

export default function ResetPasswordPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) return void toast.error('Au moins 8 caractères.');
    if (password !== confirm) return void toast.error('Les mots de passe ne correspondent pas.');
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) return void toast.error(error.message);
    toast.success('Mot de passe modifié.');
    navigate('/', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Link to="/" className="mb-6" aria-label="Mozice — accueil"><BrandLogo className="h-10" /></Link>
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6">
        <h1 className="mb-4 text-center font-heading text-2xl font-extrabold">Nouveau mot de passe</h1>
        {user ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">Nouveau mot de passe</Label>
              <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirmation</Label>
              <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>Enregistrer</Button>
          </form>
        ) : (
          <p className="text-center text-sm text-muted-foreground">
            Lien invalide ou expiré. <Link to="/forgot-password" className="text-primary underline">Demander un nouveau lien</Link>
          </p>
        )}
      </div>
    </div>
  );
}
