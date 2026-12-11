import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InfoModalProvider } from './context/InfoModalContext';
import { ShieldProvider } from './context/ShieldContext';
import Navbar from './components/Navbar';
import InfoModal from './components/InfoModal';
import GlobalNetworkLoader from './components/GlobalNetworkLoader';
import PlayNavigationLoader from './components/PlayNavigationLoader';

const AuthPage = lazy(() => import('./pages/AuthPage'));
const ProfilesPage = lazy(() => import('./pages/ProfilesPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const BrowsePage = lazy(() => import('./pages/BrowsePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const MyListPage = lazy(() => import('./pages/MyListPage'));
const WatchHistoryPage = lazy(() => import('./pages/WatchHistoryPage'));
const WatchPage = lazy(() => import('./pages/WatchPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));

function PageLoader() {
  return (
    <div className="min-h-screen bg-[#070a12] flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function ProtectedShell() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <>
      <Navbar />
      <Outlet />
      <InfoModal />
    </>
  );
}

function AdminRoute() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return <AdminDashboardPage />;
}

function PublicAuthRoute() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (user) return <Navigate to="/" replace />;
  return <AuthPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ShieldProvider>
          <InfoModalProvider>
            <GlobalNetworkLoader />
            <PlayNavigationLoader />
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/login" element={<PublicAuthRoute />} />

                <Route element={<ProtectedShell />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/profiles" element={<ProfilesPage />} />
                  <Route path="/watch" element={<WatchPage />}>
                    <Route path=":mediaType/:id" element={null} />
                    <Route path=":mediaType/:id/:episode" element={null} />
                    <Route path=":mediaType/:id/:season/:episode" element={null} />
                  </Route>
                  <Route path="/movies" element={<BrowsePage type="movie" />} />
                  <Route path="/series" element={<BrowsePage type="tv" />} />
                  <Route path="/anime" element={<BrowsePage type="anime" />} />
                  <Route path="/new" element={<BrowsePage type="new" />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/my-list" element={<MyListPage />} />
                  <Route path="/history" element={<WatchHistoryPage />} />
                  <Route path="/admin" element={<AdminRoute />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </InfoModalProvider>
        </ShieldProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
