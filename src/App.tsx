import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import Layout from './components/Layout';
import LoadingSpinner from './components/LoadingSpinner';
import ScrollToTop from './components/ScrollToTop';
import ReferralTracker from './components/ReferralTracker';
import ErrorBoundary from './components/ErrorBoundary';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import LandingPage from './pages/LandingPage';
import Register from './pages/Register';
import Ingredients from './pages/Ingredients';
import Recipes from './pages/Recipes';
import Stock from './pages/Stock';
import AIChef from './pages/AIChef';
import Calendar from './pages/Calendar';
import MenuBuilder from './pages/MenuBuilder';
import PublicMenu from './pages/PublicMenu';
import Reports from './pages/Reports';
import Clients from './pages/Clients';
import Categories from './pages/Categories';
import Profile from './pages/Profile';
import Production from './pages/Production';
import Financial from './pages/Financial';
import ShoppingList from './pages/ShoppingList';
import OnlineOrders from './pages/OnlineOrders';
import StoreSettings from './pages/StoreSettings';
import Coupons from './pages/Coupons';
import BulkCalculator from './pages/BulkCalculator';
import Settings from './pages/Settings';
import Training from './pages/Training';
import Costs from './pages/Costs';
import Community from './pages/Community';
import Admin from './pages/Admin';
import PrivacyPolicy from './pages/PrivacyPolicy';
import GoRedirect from './pages/GoRedirect';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyEmail from './pages/VerifyEmail';
import PaymentLinks from './pages/PaymentLinks';
import Linktree from './pages/Linktree';
import OrderTracking from './pages/OrderTracking';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <LoadingSpinner fullScreen />;

  if (!isAuthenticated) {
    return <Navigate to="/login" />;
  }

  return <Layout>{children}</Layout>;
}

function HomeRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <LoadingSpinner fullScreen />;

  if (!isAuthenticated) {
    return <LandingPage />;
  }

  return <Layout>{children}</Layout>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) return <LoadingSpinner fullScreen />;

  if (!isAuthenticated) {
    return <Navigate to="/login" />;
  }

  if (!user?.is_admin) {
    return <Navigate to="/" />;
  }

  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
      <ScrollToTop />
      <ReferralTracker />
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Suspense fallback={<LoadingSpinner fullScreen />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/menu/:slug" element={<PublicMenu />} />
                <Route path="/links/:slug" element={<Linktree />} />
                <Route path="/tracking/:token" element={<OrderTracking />} />
                <Route path="/go/:refCode" element={<GoRedirect />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/lp" element={<LandingPage />} />

                <Route path="/" element={
                  <HomeRoute>
                    <Dashboard />
                  </HomeRoute>
                } />

                <Route path="/ingredients" element={
                  <ProtectedRoute>
                    <Ingredients />
                  </ProtectedRoute>
                } />

                <Route path="/recipes" element={
                  <ProtectedRoute>
                    <Recipes />
                  </ProtectedRoute>
                } />

                <Route path="/stock" element={
                  <ProtectedRoute>
                    <Stock />
                  </ProtectedRoute>
                } />

                <Route path="/calendar" element={
                  <ProtectedRoute>
                    <Calendar />
                  </ProtectedRoute>
                } />

                <Route path="/menu-builder" element={
                  <ProtectedRoute>
                    <MenuBuilder />
                  </ProtectedRoute>
                } />

                <Route path="/ai-chef" element={
                  <ProtectedRoute>
                    <AIChef />
                  </ProtectedRoute>
                } />

                <Route path="/reports" element={
                  <ProtectedRoute>
                    <Reports />
                  </ProtectedRoute>
                } />

                <Route path="/clients" element={
                  <ProtectedRoute>
                    <Clients />
                  </ProtectedRoute>
                } />

                <Route path="/categories" element={
                  <ProtectedRoute>
                    <Categories />
                  </ProtectedRoute>
                } />
                <Route path="/training" element={
                  <ProtectedRoute>
                    <Training />
                  </ProtectedRoute>
                } />

                <Route path="/community" element={
                  <ProtectedRoute>
                    <Community />
                  </ProtectedRoute>
                } />

                <Route path="/admin" element={
                  <AdminRoute>
                    <Admin />
                  </AdminRoute>
                } />

                <Route path="/profile" element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                } />

                <Route path="/production" element={
                  <ProtectedRoute>
                    <Production />
                  </ProtectedRoute>
                } />

                <Route path="/financial" element={
                  <ProtectedRoute>
                    <Financial />
                  </ProtectedRoute>
                } />

                <Route path="/payment-links" element={
                  <ProtectedRoute>
                    <PaymentLinks />
                  </ProtectedRoute>
                } />

                <Route path="/shopping-list" element={
                  <ProtectedRoute>
                    <ShoppingList />
                  </ProtectedRoute>
                } />

                <Route path="/online-orders" element={
                  <ProtectedRoute>
                    <OnlineOrders />
                  </ProtectedRoute>
                } />

                <Route path="/store-settings" element={
                  <ProtectedRoute>
                    <StoreSettings />
                  </ProtectedRoute>
                } />

                <Route path="/coupons" element={
                  <ProtectedRoute>
                    <Coupons />
                  </ProtectedRoute>
                } />

                <Route path="/calculator" element={
                  <ProtectedRoute>
                    <BulkCalculator />
                  </ProtectedRoute>
                } />

                <Route path="/settings" element={
                  <ProtectedRoute>
                    <Settings />
                  </ProtectedRoute>
                } />

                <Route path="/costs" element={
                  <ProtectedRoute>
                    <Costs />
                  </ProtectedRoute>
                } />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
    </ErrorBoundary>
  );
}
