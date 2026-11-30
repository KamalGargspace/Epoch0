import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, ROLE_DEFAULT_ROUTE, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/common/Navbar';
import { RoleGuard } from './components/common/RoleGuard';
import { LoginPage } from './pages/LoginPage';
import { ApplyPage } from './pages/ApplyPage';
import { ApplicationsListPage } from './pages/ApplicationsListPage';
import { ApplicationDetailPage } from './pages/ApplicationDetailPage';
import { ReviewQueuePage } from './pages/ReviewQueuePage';
import { CaseComparePage } from './pages/CaseComparePage';
import { AdminPage } from './pages/AdminPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      retry: 1,
    },
  },
});

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  const target = ROLE_DEFAULT_ROUTE[user.role] || '/apply';
  return <Navigate to={target} replace />;
}

export function AppRoutes() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      <Navbar />
      <main className="px-4 py-6 sm:px-6">
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/apply"
            element={
              <RoleGuard allowedRoles={['applicant', 'reviewer', 'admin']}>
                <ApplyPage />
              </RoleGuard>
            }
          />
          <Route
            path="/applications"
            element={
              <RoleGuard allowedRoles={['applicant', 'reviewer', 'admin']}>
                <ApplicationsListPage />
              </RoleGuard>
            }
          />
          <Route
            path="/applications/:id"
            element={
              <RoleGuard allowedRoles={['applicant', 'reviewer', 'admin']}>
                <ApplicationDetailPage />
              </RoleGuard>
            }
          />
          <Route
            path="/review"
            element={
              <RoleGuard allowedRoles={['reviewer', 'admin']}>
                <ReviewQueuePage />
              </RoleGuard>
            }
          />
          <Route
            path="/review/:taskId"
            element={
              <RoleGuard allowedRoles={['reviewer', 'admin']}>
                <CaseComparePage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleGuard allowedRoles={['reviewer', 'admin']}>
                <AdminPage />
              </RoleGuard>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
