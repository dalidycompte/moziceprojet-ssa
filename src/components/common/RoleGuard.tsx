import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface RoleGuardProps {
  children: React.ReactNode;
  require: 'pro' | 'admin';
}

export function RoleGuard({ children, require }: RoleGuardProps) {
  const { user, profile, loading } = useAuth();

  // Tant que la session est restaurée mais que le profil n'est pas encore connu
  // (cas d'une actualisation de page), on attend : ne jamais rediriger trop tôt.
  if (loading || (user && profile === null)) {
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
