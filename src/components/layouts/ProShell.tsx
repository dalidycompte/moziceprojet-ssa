import {
  BarChart3,
  Bell,
  CalendarClock,
  CreditCard,
  Image,
  LayoutDashboard,
  Lock,
  MessageSquare,
  PlusCircle,
  Radar,
  Settings,
  Star,
  Store,
  Tag,
} from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { DashboardLayout, type DashboardNavItem } from '@/components/layouts/DashboardLayout';
import { SubscriptionExpiryWarning } from '@/components/pro/SubscriptionExpiryWarning';
import { useAuth } from '@/contexts/AuthContext';

const NAV: DashboardNavItem[] = [
  { label: "Vue d'ensemble", path: '/pro', icon: LayoutDashboard, end: true },
  { label: 'Mon profil professionnel', path: '/pro/profile', icon: Store },
  { label: 'Mes annonces', path: '/pro/listings', icon: Tag },
  { label: 'Ajouter une annonce', path: '/pro/listings/new', icon: PlusCircle },
  { label: 'Galerie photos', path: '/pro/gallery', icon: Image },
  { label: 'Messagerie', path: '/pro/messages', icon: MessageSquare },
  { label: 'Avis clients', path: '/pro/reviews', icon: Star },
  { label: 'Statistiques', path: '/pro/stats', icon: BarChart3 },
  { label: 'Abonnement', path: '/pro/subscription', icon: CalendarClock },
  { label: 'Historique des paiements', path: '/pro/payments', icon: CreditCard },
  { label: 'Notifications', path: '/pro/notifications', icon: Bell },
  { label: 'Paramètres', path: '/pro/settings', icon: Settings },
  { label: 'Sécurité', path: '/pro/security', icon: Lock },
];

export function ProShell() {
  const { profile } = useAuth();
  const isCarRental = profile?.account_type === 'car_rental';
  const navItems = isCarRental
    ? NAV.flatMap((item) => {
        if (item.path === '/pro/profile') return [{ ...item, label: "Profil de l'agence" }];
        if (item.path === '/pro/listings') return [{ ...item, label: 'Ma flotte de véhicules' }];
        if (item.path === '/pro/listings/new') {
          return [
            { ...item, label: 'Ajouter un véhicule' },
            { label: 'Tracer le véhicule', path: '/pro/tracking', icon: Radar },
          ];
        }
        if (item.path === '/pro/messages') return [{ ...item, label: 'Demandes de location' }];
        if (item.path === '/pro/reviews') return [{ ...item, label: 'Avis clients' }];
        return [item];
      })
    : NAV;
  return (
    <DashboardLayout
      navItems={navItems}
      spaceLabel="Espace Partenaire"
      spaceName="Mozice Pro"
      subtitle={isCarRental ? `Agence de location — ${profile?.email ?? ''}` : (profile?.email ?? undefined)}
      breadcrumb="Espace professionnel"
    >
      <>
        <SubscriptionExpiryWarning />
        <Outlet />
      </>
    </DashboardLayout>
  );
}
