import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageMeta from '@/components/common/PageMeta';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <>
      <PageMeta title="Page introuvable | Mozice" description="La page demandée n'existe pas ou a été déplacée." />
      <div className="auth-canvas flex min-h-screen flex-col items-center justify-center px-4 py-12 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-5 font-heading text-4xl font-extrabold tracking-tight md:text-5xl">404</p>
        <h1 className="mt-2 font-heading text-xl font-bold text-balance md:text-2xl">Page introuvable</h1>
        <p className="mt-2 max-w-sm text-sm text-pretty text-muted-foreground">
          La page demandée n'existe pas ou a été déplacée. Revenez à l'accueil pour poursuivre votre recherche.
        </p>
        <Button asChild className="mt-6 min-h-11">
          <Link to="/">Retour à l'accueil</Link>
        </Button>
      </div>
    </>
  );
}
