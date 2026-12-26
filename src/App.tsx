import { Capacitor } from '@capacitor/core';
import React from 'react';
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
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CountryProvider } from '@/contexts/CountryContext';
import AdminBusinessesPage from '@/pages/admin/AdminBusinessesPage';
import AdminDashboardPage from '@/pages/admin/AdminDashboardPage';
import AdminListingsPage from '@/pages/admin/AdminListingsPage';
import AdminNotificationsPage from '@/pages/admin/AdminNotificationsPage';
import AdminPaymentsPage from '@/pages/admin/AdminPaymentsPage';
import AdminReportsPage from '@/pages/admin/AdminReportsPage';
import AdminReviewsPage from '@/pages/admin/AdminReviewsPage';
import AdminSecurityPage from '@/pages/admin/AdminSecurityPage';
import AdminSettingsPage from '@/pages/admin/AdminSettingsPage';
import AdminStatsPage from '@/pages/admin/AdminStatsPage';
import AdminSubscriptionsPage from '@/pages/admin/AdminSubscriptionsPage';
import AdminUsersPage from '@/pages/admin/AdminUsersPage';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import CarRentalListingsPage from '@/pages/pro/CarRentalListingsPage';
import CarRentalOverviewPage from '@/pages/pro/CarRentalOverviewPage';
import CarRentalTrackingPage from '@/pages/pro/CarRentalTrackingPage';
import ProGalleryPage from '@/pages/pro/ProGalleryPage';
import ProListingFormPage from '@/pages/pro/ProListingFormPage';
import ProListingsPage from '@/pages/pro/ProListingsPage';
import ProMessagesPage from '@/pages/pro/ProMessagesPage';
import ProNotificationsPage from '@/pages/pro/ProNotificationsPage';
import ProOverviewPage from '@/pages/pro/ProOverviewPage';
import ProPaymentsPage from '@/pages/pro/ProPaymentsPage';
import ProProfilePage from '@/pages/pro/ProProfilePage';
import ProReviewsPage from '@/pages/pro/ProReviewsPage';
import ProSecurityPage from '@/pages/pro/ProSecurityPage';
import ProSettingsPage from '@/pages/pro/ProSettingsPage';
import ProStatsPage from '@/pages/pro/ProStatsPage';
import ProSubscriptionPage from '@/pages/pro/ProSubscriptionPage';
import BusinessPage from '@/pages/public/BusinessPage';
import AboutPage from '@/pages/public/AboutPage';
import FavoritesPage from '@/pages/public/FavoritesPage';
import HomePage from '@/pages/public/HomePage';
import HowItWorksPage from '@/pages/public/HowItWorksPage';
import LegalPage from '@/pages/public/LegalPage';
import ListingDetailPage from '@/pages/public/ListingDetailPage';
import NearbyPage from '@/pages/public/NearbyPage';
import PricingPage from '@/pages/public/PricingPage';
import SearchPage from '@/pages/public/SearchPage';
import VideosPage from '@/pages/public/VideosPage';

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
      <AuthProvider>
        <CountryProvider>
        <RouteGuard>
          <ScrollToTop />
          <IntersectObserver />
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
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
          <Toaster />
        </RouteGuard>
        </CountryProvider>
      </AuthProvider>
    </Router>
  );
};

export default App;
