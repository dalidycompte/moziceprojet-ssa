import { Capacitor } from '@capacitor/core';
import {
  Building2,
  Car,
  ChevronDown,
  CircleHelp,
  Clapperboard,
  Download,
  Heart,
  Home,
  Info,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Tag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/common/BrandLogo';
import { CountryFlag } from '@/components/common/CountryFlag';
import { MobileBottomNav } from '@/components/layouts/MobileBottomNav';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAuth } from '@/contexts/AuthContext';
import { useCountryLocation } from '@/contexts/CountryContext';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { fetchPlatformSettings } from '@/services/api';

const NAV_ITEMS = [
  { label: 'Accueil', path: '/', icon: Home },
  { label: 'Hôtels', path: '/hotels', icon: Building2 },
  { label: 'Appartements', path: '/apartments', icon: Home },
  { label: 'Restaurants', path: '/restaurants', icon: UtensilsCrossed },
  { label: 'Voitures', path: '/cars', icon: Car },
];

const MORE_ITEMS = [
  { label: 'À propos de nous', path: '/about', icon: Info },
  { label: 'Comment ça marche ?', path: '/how-it-works', icon: CircleHelp },
  { label: 'Tarifs', path: '/pricing', icon: Tag },
  { label: 'À proximité', path: '/nearby', icon: MapPin },
  { label: 'Vidéos', path: '/videos', icon: Clapperboard },
  { label: 'Favoris', path: '/favorites', icon: Heart },
];

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  return { dark, toggle: () => setDark((value) => !value) };
}

export function PublicLayout() {
  const { user, profile, signOut, isAdmin, isPro } = useAuth();
  const { country } = useCountryLocation();
  const [open, setOpen] = useState(false);
  const { dark, toggle } = useTheme();
  const location = useLocation();
  const isNative = Capacitor.isNativePlatform();
  const [appDownloadUrl, setAppDownloadUrl] = useState('');

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (isNative) return;
    let active = true;
    fetchPlatformSettings()
      .then((settings) => {
        if (active && typeof settings.app_download_url === 'string') setAppDownloadUrl(settings.app_download_url);
      })
      .catch(() => {
        if (active) setAppDownloadUrl('');
      });
    return () => {
      active = false;
    };
  }, [isNative]);

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <a
        href="#contenu-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Aller au contenu principal
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-2 px-3 md:px-5">
          <Link to="/" className="flex shrink-0 items-center" aria-label="Mozice — accueil">
            <BrandLogo className="h-7 md:h-8" />
          </Link>

          <nav className="ml-2 hidden flex-1 items-center gap-0.5 xl:flex">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-2 py-1.5 text-xs font-medium transition-colors lg:px-2.5',
                    isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Découvrir
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                {MORE_ITEMS.map((item) => (
                  <DropdownMenuItem key={item.path} asChild>
                    <Link to={item.path}>
                      <item.icon className="mr-2 h-4 w-4" />
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="ml-auto flex items-center gap-1">
            {/* Pays du visiteur : drapeau en image, visible sur desktop, tablette et mobile */}
            <Link
              to="/"
              className="mr-1 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={`Pays affiché : ${country.name}. Modifier le pays`}
              title={`${country.name} — cliquez pour changer de pays`}
            >
              <CountryFlag code={country.code} name={country.name} className="h-[18px] w-7" />
              <span className="hidden max-w-28 truncate sm:inline">{country.name}</span>
            </Link>
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Changer de thème" aria-pressed={dark} className="hidden xl:inline-flex">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="gap-1.5 px-1.5">
                    <Avatar className="h-7 w-7">
                      <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                        {initials(profile?.first_name, profile?.last_name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden max-w-28 truncate text-sm font-medium xl:inline">
                      {profile?.first_name ?? 'Mon compte'}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate">{profile?.email ?? user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {isPro && (
                    <DropdownMenuItem asChild>
                      <Link to="/pro">
                        <LayoutDashboard className="mr-2 h-4 w-4" /> Espace professionnel
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {isAdmin && (
                    <DropdownMenuItem asChild>
                      <Link to="/admin">
                        <ShieldCheck className="mr-2 h-4 w-4" /> Administration
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild>
                    <Link to="/favorites">
                      <Heart className="mr-2 h-4 w-4" /> Mes favoris
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => void signOut()}>
                    <LogOut className="mr-2 h-4 w-4" /> Déconnexion
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button variant="ghost" asChild className="hidden px-2 text-xs xl:inline-flex">
                  <Link to="/login">Connexion</Link>
                </Button>
                <Button asChild className="hidden whitespace-nowrap px-2.5 text-xs xl:inline-flex">
                  <Link to="/register">Inscription professionnelle</Link>
                </Button>
              </>
            )}

            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="xl:hidden" aria-label="Ouvrir le menu">
                  {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 bg-card p-0">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <div className="flex flex-col gap-0.5 p-3 pt-10">
                  <div className="mb-2 flex items-center gap-2 rounded-md bg-muted/60 px-2.5 py-2 text-xs font-medium" aria-label={`Pays affiché : ${country.name}`}>
                    <CountryFlag code={country.code} name={country.name} className="h-[18px] w-7" />
                    <span className="truncate">{country.name}</span>
                  </div>
                  {NAV_ITEMS.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.path === '/'}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex min-h-10 items-center gap-2 rounded-md px-2.5 text-xs font-medium',
                          isActive ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted',
                        )
                      }
                    >
                      <item.icon className="h-3.5 w-3.5" />
                      {item.label}
                    </NavLink>
                  ))}
                  {MORE_ITEMS.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex min-h-10 items-center gap-2 rounded-md px-2.5 text-xs font-medium',
                          isActive ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted',
                        )
                      }
                    >
                      <item.icon className="h-3.5 w-3.5" />
                      {item.label}
                    </NavLink>
                  ))}
                  <div className="mt-2 flex flex-col gap-1.5 border-t border-border pt-2">
                    {user ? (
                      <>
                        {isPro && (
                          <Button variant="secondary" asChild onClick={() => setOpen(false)}>
                            <Link to="/pro">Espace professionnel</Link>
                          </Button>
                        )}
                        {isAdmin && (
                          <Button variant="secondary" asChild onClick={() => setOpen(false)}>
                            <Link to="/admin">Administration</Link>
                          </Button>
                        )}
                        <Button variant="ghost" onClick={() => void signOut()}>
                          Déconnexion
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button variant="secondary" asChild onClick={() => setOpen(false)}>
                          <Link to="/login">Connexion</Link>
                        </Button>
                        <Button asChild onClick={() => setOpen(false)}>
                          <Link to="/register">Inscription professionnelle</Link>
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" onClick={toggle} className="justify-start gap-2">
                      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                      {dark ? 'Mode clair' : 'Mode sombre'}
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main id="contenu-principal" tabIndex={-1} className="flex-1 pb-20 focus:outline-none md:pb-0">
        <Outlet />
      </main>

      {!isNative && <footer className="mt-16 hidden border-t border-border bg-card md:block">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 md:grid-cols-4 md:px-6">
          <div className="md:col-span-2">
            <Link to="/" className="flex w-fit items-center" aria-label="Mozice — accueil">
              <BrandLogo className="h-9" />
            </Link>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              Hôtels, appartements, restaurants et location de voitures à portée de clic. Trouvez et réservez tout au
              même endroit.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold">Explorer</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/hotels" className="hover:text-foreground">Hôtels</Link></li>
              <li><Link to="/apartments" className="hover:text-foreground">Appartements</Link></li>
              <li><Link to="/restaurants" className="hover:text-foreground">Restaurants</Link></li>
              <li><Link to="/cars" className="hover:text-foreground">Location de voitures</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold">Professionnels</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/about" className="hover:text-foreground">À propos de nous</Link></li>
              <li><Link to="/how-it-works" className="hover:text-foreground">Comment ça marche ?</Link></li>
              <li><Link to="/pricing" className="hover:text-foreground">Tarifs et abonnements</Link></li>
              <li><Link to="/register" className="hover:text-foreground">Publier mes annonces</Link></li>
              <li><Link to="/login" className="hover:text-foreground">Espace professionnel</Link></li>
              <li><Link to="/legal" className="hover:text-foreground">Conditions générales</Link></li>
              <li><Link to="/legal#privacy" className="hover:text-foreground">Politique de confidentialité</Link></li>
            </ul>
          </div>
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-4 text-center text-xs text-muted-foreground sm:flex-row sm:text-left md:px-6">
          <span>© {new Date().getFullYear()} Mozice. Tous droits réservés.</span>
          {appDownloadUrl && (
            <a
              href={appDownloadUrl}
              download="Mozice.apk"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Download className="h-4 w-4" />
              Télécharger l’application
            </a>
          )}
        </div>
      </footer>}
      <MobileBottomNav isPro={isPro} isAdmin={isAdmin} appDownloadUrl={appDownloadUrl} />
    </div>
  );
}
