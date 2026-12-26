import { Building2, Car, Clapperboard, Download, Heart, Home, MapPin, Plus, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

const ITEMS = [
  { label: 'Accueil', path: '/', icon: Home, end: true },
  { label: 'Vidéos', path: '/videos', icon: Clapperboard },
  { label: 'À proximité', path: '/nearby', icon: MapPin },
  { label: 'Favoris', path: '/favorites', icon: Heart },
];

const EXPLORE_ITEMS = [
  { label: 'Hôtels', path: '/hotels', icon: Building2 },
  { label: 'Appartements', path: '/apartments', icon: Home },
  { label: 'Restaurants', path: '/restaurants', icon: UtensilsCrossed },
  { label: 'Location de voitures', path: '/cars', icon: Car },
];

const PROFESSIONAL_ITEMS = [
  { label: 'À propos de nous', path: '/about' },
  { label: 'Comment ça marche ?', path: '/how-it-works' },
  { label: 'Tarifs et abonnements', path: '/pricing' },
  { label: 'Publier mes annonces', path: '/register' },
  { label: 'Espace professionnel', path: '/login' },
  { label: 'Conditions générales', path: '/legal' },
  { label: 'Politique de confidentialité', path: '/legal#privacy' },
];

interface MobileBottomNavProps {
  isPro?: boolean;
  isAdmin?: boolean;
  appDownloadUrl?: string;
}

export function MobileBottomNav({ isPro = false, isAdmin = false, appDownloadUrl = '' }: MobileBottomNavProps) {
  const [plusOpen, setPlusOpen] = useState(false);

  return (
    <>
      <nav
        aria-label="Navigation principale mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(15,23,42,0.08)] backdrop-blur supports-[backdrop-filter]:bg-card/85 md:hidden"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-5">
          {ITEMS.map(({ label, path, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
                  isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )
              }
              aria-label={label}
            >
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-8 w-12 items-center justify-center rounded-full', isActive && 'bg-primary/10')}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
          <Button
            type="button"
            variant="ghost"
            onClick={() => setPlusOpen(true)}
            aria-label="Plus d’options"
            aria-expanded={plusOpen}
            className={cn(
              'flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-none px-1 text-[11px] font-medium text-muted-foreground hover:text-foreground',
              plusOpen && 'text-primary',
            )}
          >
            <span className={cn('flex h-8 w-12 items-center justify-center rounded-full', plusOpen && 'bg-primary/10')}>
              <Plus className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="max-w-full truncate">Plus</span>
          </Button>
        </div>
      </nav>

      <Sheet open={plusOpen} onOpenChange={setPlusOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] overflow-y-auto rounded-t-2xl px-4 pb-[env(safe-area-inset-bottom)]"
        >
          <SheetTitle className="mb-3 text-left text-base">Plus</SheetTitle>
          <Link
            to="/"
            onClick={() => setPlusOpen(false)}
            className="mb-5 flex w-fit items-center"
            aria-label="Mozice — accueil"
          >
            <BrandLogo className="h-8" />
          </Link>
          <p className="mb-4 text-xs leading-relaxed text-muted-foreground">
            Hôtels, appartements, restaurants et location de voitures à portée de clic. Trouvez et réservez tout au même endroit.
          </p>

          <section aria-labelledby="plus-explorer">
            <h2 id="plus-explorer" className="mb-1.5 text-xs font-semibold">Explorer</h2>
            <div className="grid grid-cols-2 gap-1.5">
              {EXPLORE_ITEMS.map(({ label, path, icon: Icon }) => (
                <Link
                  key={path}
                  to={path}
                  onClick={() => setPlusOpen(false)}
                  className="flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </section>

          <section aria-labelledby="plus-professionnels" className="mt-4 border-t border-border pt-3">
            <h2 id="plus-professionnels" className="mb-1.5 text-xs font-semibold">Professionnels</h2>
            <div className="grid gap-1">
              {PROFESSIONAL_ITEMS.map(({ label, path }) => (
                <Link
                  key={path}
                  to={path}
                  onClick={() => setPlusOpen(false)}
                  className="rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {label}
                </Link>
              ))}
              {isPro && (
                <Link to="/pro" onClick={() => setPlusOpen(false)} className="rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                  Mon espace professionnel
                </Link>
              )}
              {isAdmin && (
                <Link to="/admin" onClick={() => setPlusOpen(false)} className="rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                  Administration
                </Link>
              )}
              {appDownloadUrl && (
                <a
                  href={appDownloadUrl}
                  download="Mozice.apk"
                  onClick={() => setPlusOpen(false)}
                  className="mt-1.5 inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Télécharger l’application
                </a>
              )}
            </div>
          </section>
        </SheetContent>
      </Sheet>
    </>
  );
}
