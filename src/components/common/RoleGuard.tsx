import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface RoleGuardProps {
  children: React.ReactNode;
  require: 'pro' | 'admin';
}

export function RoleGuard({ children, require }: RoleGuardProps) {
  const { user, profile, loading } = useAuth();

  // `loading` couvre la restauration de session ET le chargement du profil
  // (voir AuthContext) : tant qu'il est vrai, on attend, on ne redirige jamais
  // trop tôt. C'est ce qui empêchait la page de rester en place après actualisation.
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: window.location.pathname }} />;

  if (require === 'admin' && profile?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  if (require === 'pro' && !profile?.account_type && profile?.role !== 'admin') {
    return <Navigate to="/register" replace />;
  }

  return <>{children}</>;
}
