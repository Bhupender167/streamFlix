import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InfoModalProvider } from './context/InfoModalContext';
import Navbar from './components/Navbar';
import InfoModal from './components/InfoModal';
import AuthPage from './pages/AuthPage';
import ProfilesPage from './pages/ProfilesPage';
import HomePage from './pages/HomePage';
import BrowsePage from './pages/BrowsePage';
import SearchPage from './pages/SearchPage';
import MyListPage from './pages/MyListPage';
import WatchHistoryPage from './pages/WatchHistoryPage';
import WatchPage from './pages/WatchPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

function ProtectedShell() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#141414] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#E50914] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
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
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return <AdminDashboardPage />;
}

function ProtectedWatchRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <>
      <WatchPage />
      <InfoModal />
    </>
  );
}

function ProtectedProfilesRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <ProfilesPage />;
}

function PublicAuthRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return <AuthPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <InfoModalProvider>
          <Routes>
            <Route path="/login" element={<PublicAuthRoute />} />
            <Route path="/profiles" element={<ProtectedProfilesRoute />} />
            <Route path="/watch/:mediaType/:id" element={<ProtectedWatchRoute />} />
            <Route path="/watch/:mediaType/:id/:episode" element={<ProtectedWatchRoute />} />
            <Route path="/watch/:mediaType/:id/:season/:episode" element={<ProtectedWatchRoute />} />

            <Route element={<ProtectedShell />}>
              <Route path="/" element={<HomePage />} />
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
        </InfoModalProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
