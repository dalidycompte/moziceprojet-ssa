import { Capacitor } from '@capacitor/core';
import React, { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import IntersectObserver from '@/components/common/IntersectObserver';
import { RoleGuard } from '@/components/common/RoleGuard';
import { RouteGuard } from '@/components/common/RouteGuard';
import { ScrollToTop } from '@/components/common/ScrollToTop';
import { AdminShell } from '@/components/layouts/AdminShell';
import { ProShell } from '@/components/layouts/ProShell';
import { PublicLayout } from '@/components/layouts/PublicLayout';
import { NativeBackButton } from '@/components/native/NativeBackButton';
import { NativePermissions } from '@/components/native/NativePermissions';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CountryProvider } from '@/contexts/CountryContext';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage';
import AboutPage from '@/pages/public/AboutPage';
import BusinessPage from '@/pages/public/BusinessPage';
import FavoritesPage from '@/pages/public/FavoritesPage';
import HomePage from '@/pages/public/HomePage';
import HowItWorksPage from '@/pages/public/HowItWorksPage';
import LegalPage from '@/pages/public/LegalPage';
import ListingDetailPage from '@/pages/public/ListingDetailPage';
import NearbyPage from '@/pages/public/NearbyPage';
import PricingPage from '@/pages/public/PricingPage';
import SearchPage from '@/pages/public/SearchPage';
import VideosPage from '@/pages/public/VideosPage';

const AdminBusinessesPage = lazy(() => import('@/pages/admin/AdminBusinessesPage'));
const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminDashboardPage'));
const AdminListingsPage = lazy(() => import('@/pages/admin/AdminListingsPage'));
const AdminNotificationsPage = lazy(() => import('@/pages/admin/AdminNotificationsPage'));
const AdminPaymentsPage = lazy(() => import('@/pages/admin/AdminPaymentsPage'));
const AdminReportsPage = lazy(() => import('@/pages/admin/AdminReportsPage'));
const AdminReviewsPage = lazy(() => import('@/pages/admin/AdminReviewsPage'));
const AdminSecurityPage = lazy(() => import('@/pages/admin/AdminSecurityPage'));
const AdminSettingsPage = lazy(() => import('@/pages/admin/AdminSettingsPage'));
const AdminStatsPage = lazy(() => import('@/pages/admin/AdminStatsPage'));
const AdminSubscriptionsPage = lazy(() => import('@/pages/admin/AdminSubscriptionsPage'));
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'));
const CarRentalListingsPage = lazy(() => import('@/pages/pro/CarRentalListingsPage'));
const CarRentalOverviewPage = lazy(() => import('@/pages/pro/CarRentalOverviewPage'));
const CarRentalTrackingPage = lazy(() => import('@/pages/pro/CarRentalTrackingPage'));
const ProGalleryPage = lazy(() => import('@/pages/pro/ProGalleryPage'));
const ProListingFormPage = lazy(() => import('@/pages/pro/ProListingFormPage'));
const ProListingsPage = lazy(() => import('@/pages/pro/ProListingsPage'));
const ProMessagesPage = lazy(() => import('@/pages/pro/ProMessagesPage'));
const ProNotificationsPage = lazy(() => import('@/pages/pro/ProNotificationsPage'));
const ProOverviewPage = lazy(() => import('@/pages/pro/ProOverviewPage'));
const ProPaymentsPage = lazy(() => import('@/pages/pro/ProPaymentsPage'));
const ProProfilePage = lazy(() => import('@/pages/pro/ProProfilePage'));
const ProReviewsPage = lazy(() => import('@/pages/pro/ProReviewsPage'));
const ProSecurityPage = lazy(() => import('@/pages/pro/ProSecurityPage'));
const ProSettingsPage = lazy(() => import('@/pages/pro/ProSettingsPage'));
const ProStatsPage = lazy(() => import('@/pages/pro/ProStatsPage'));
const ProSubscriptionPage = lazy(() => import('@/pages/pro/ProSubscriptionPage'));

function ProOverviewRoute() {
  const { profile } = useAuth();
  return profile?.account_type === 'car_rental' ? <CarRentalOverviewPage /> : <ProOverviewPage />;
}

function ProListingsRoute() {
  const { profile } = useAuth();
  return profile?.account_type === 'car_rental' ? <CarRentalListingsPage /> : <ProListingsPage />;
}

const App: React.FC = () => {
  const Router = Capacitor.isNativePlatform() ? HashRouter : BrowserRouter;
  return (
    <Router basename={import.meta.env.BASE_URL}>
      <NativePermissions />
      <NativeBackButton />
      <PwaInstallPrompt />
      <AuthProvider>
        <CountryProvider>
        <RouteGuard>
          <ScrollToTop />
          <IntersectObserver />
          <Suspense fallback={<div className="p-8 text-center text-sm">Chargement…</div>}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/hotels" element={<SearchPage category="hotel" />} />
              <Route path="/apartments" element={<SearchPage category="apartment" />} />
              <Route path="/restaurants" element={<SearchPage category="restaurant" />} />
              <Route path="/cars" element={<SearchPage category="car_rental" />} />
              <Route path="/nearby" element={<NearbyPage />} />
              <Route path="/favorites" element={<FavoritesPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/listing/:id" element={<ListingDetailPage />} />
              <Route path="/business/:id" element={<BusinessPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/legal" element={<LegalPage />} />
            </Route>

            <Route path="/videos" element={<VideosPage />} />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            <Route
              path="/pro"
              element={
                <RoleGuard require="pro">
                  <ProShell />
                </RoleGuard>
              }
            >
              <Route index element={<ProOverviewRoute />} />
              <Route path="profile" element={<ProProfilePage />} />
              <Route path="listings" element={<ProListingsRoute />} />
              <Route path="listings/new" element={<ProListingFormPage />} />
              <Route path="listings/:id/edit" element={<ProListingFormPage />} />
              <Route path="tracking" element={<CarRentalTrackingPage />} />
              <Route path="gallery" element={<ProGalleryPage />} />
              <Route path="messages" element={<ProMessagesPage />} />
              <Route path="reviews" element={<ProReviewsPage />} />
              <Route path="stats" element={<ProStatsPage />} />
              <Route path="subscription" element={<ProSubscriptionPage />} />
              <Route path="payments" element={<ProPaymentsPage />} />
              <Route path="notifications" element={<ProNotificationsPage />} />
              <Route path="settings" element={<ProSettingsPage />} />
              <Route path="security" element={<ProSecurityPage />} />
            </Route>

            <Route
              path="/admin"
              element={
                <RoleGuard require="admin">
                  <AdminShell />
                </RoleGuard>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="businesses" element={<AdminBusinessesPage />} />
              <Route path="listings" element={<AdminListingsPage />} />
              <Route path="reviews" element={<AdminReviewsPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
              <Route path="payments" element={<AdminPaymentsPage />} />
              <Route path="stats" element={<AdminStatsPage />} />
              <Route path="notifications" element={<AdminNotificationsPage />} />
              <Route path="security" element={<AdminSecurityPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
          <Toaster />
        </RouteGuard>
        </CountryProvider>
      </AuthProvider>
    </Router>
  );
};

export default App;
