import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, ROLE_DEFAULT_ROUTE, useAuth } from './context/AuthContext';
import { Navbar } from './components/common/Navbar';
import { RoleGuard } from './components/common/RoleGuard';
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
  const target = ROLE_DEFAULT_ROUTE[user?.role] || '/apply';
  return <Navigate to={target} replace />;
}

export function AppRoutes() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="px-4 py-6 sm:px-6">
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route
            path="/apply"
            element={
              <RoleGuard allowedRoles={['applicant', 'officer', 'admin']}>
                <ApplyPage />
              </RoleGuard>
            }
          />
          <Route path="/applications" element={<ApplicationsListPage />} />
          <Route path="/applications/:id" element={<ApplicationDetailPage />} />
          <Route
            path="/review"
            element={
              <RoleGuard allowedRoles={['officer', 'reviewer', 'admin']}>
                <ReviewQueuePage />
              </RoleGuard>
            }
          />
          <Route
            path="/review/:taskId"
            element={
              <RoleGuard allowedRoles={['officer', 'reviewer', 'admin']}>
                <CaseComparePage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleGuard allowedRoles={['admin']}>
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
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
