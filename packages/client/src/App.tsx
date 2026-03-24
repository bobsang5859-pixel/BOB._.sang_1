import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import Layout from './components/Layout';

// Lazy-loaded pages
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ItemListPage = lazy(() => import('./pages/items/ItemListPage'));
const ItemDetailPage = lazy(() => import('./pages/items/ItemDetailPage'));
const RequestListPage = lazy(() => import('./pages/requests/RequestListPage'));
const RequestCreatePage = lazy(() => import('./pages/requests/RequestCreatePage'));
const ApprovalListPage = lazy(() => import('./pages/requests/ApprovalListPage'));
const PurchaseListPage = lazy(() => import('./pages/purchase/PurchaseListPage'));
const ReceiptListPage = lazy(() => import('./pages/purchase/ReceiptListPage'));
const InventoryPage = lazy(() => import('./pages/inventory/InventoryPage'));
const StockOutPage = lazy(() => import('./pages/inventory/StockOutPage'));
const PatientListPage = lazy(() => import('./pages/patients/PatientListPage'));
const AlertDashboardPage = lazy(() => import('./pages/alerts/AlertDashboardPage'));
const UsagePage = lazy(() => import('./pages/usage/UsagePage'));
const LoansPage = lazy(() => import('./pages/usage/LoansPage'));
const ReceiptCheckPage = lazy(() => import('./pages/usage/ReceiptCheckPage'));
const StatsPage = lazy(() => import('./pages/stats/StatsPage'));
const SystemPage = lazy(() => import('./pages/system/SystemPage'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

const Loading = () => (
  <div className="flex items-center justify-center h-screen">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
  </div>
);

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <Layout>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/items" element={<ItemListPage />} />
                    <Route path="/items/:id" element={<ItemDetailPage />} />
                    <Route path="/requests" element={<RequestListPage />} />
                    <Route path="/requests/new" element={<RequestCreatePage />} />
                    <Route path="/approvals" element={<ApprovalListPage />} />
                    <Route path="/purchase" element={<PurchaseListPage />} />
                    <Route path="/receipts" element={<ReceiptListPage />} />
                    <Route path="/inventory" element={<InventoryPage />} />
                    <Route path="/stock-out" element={<StockOutPage />} />
                    <Route path="/patients" element={<PatientListPage />} />
                    <Route path="/usage" element={<UsagePage />} />
                    <Route path="/loans" element={<LoansPage />} />
                    <Route path="/receipt-check" element={<ReceiptCheckPage />} />
                    <Route path="/alerts" element={<AlertDashboardPage />} />
                    <Route path="/stats/*" element={<StatsPage />} />
                    <Route path="/system" element={<SystemPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Layout>
              </ProtectedRoute>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
