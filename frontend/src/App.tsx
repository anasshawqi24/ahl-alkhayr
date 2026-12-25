import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import AppLayout from '@/components/layout/AppLayout'
import LoginPage from '@/pages/auth/LoginPage'
import DashboardPage from '@/pages/dashboard/DashboardPage'
import ThamaratKhayrRouter from '@/pages/initiatives/thamarat-khayr'
import NoorAlFajrRouter from '@/pages/initiatives/noor-alfajr'
import ComingSoonInitiativePage from '@/pages/initiatives/ComingSoonInitiativePage'
import FamiliesPage from '@/pages/families/FamiliesPage'
import FamilyCasePage from '@/pages/families/FamilyCasePage'
import AdminPage from '@/pages/admin/AdminPage'
import FinancePage from '@/pages/finance/FinancePage'
import ProfilePage from '@/pages/profile/ProfilePage'
import UnauthorizedPage from '@/pages/UnauthorizedPage'

export default function App() {
  return (
    <Routes>
      {/* صفحة تسجيل الدخول */}
      <Route path="/login" element={<LoginPageWrapper />} />

      {/* صفحة غير مصرح */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* الصفحات المحمية */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <AppLayout>
              <Routes>
                <Route index element={<DashboardPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="initiatives/thamarat-khayr/*" element={<ThamaratKhayrRouter />} />
                <Route path="initiatives/noor-alfajr/*" element={<NoorAlFajrRouter />} />
                <Route
                  path="initiatives/kiswat-alkarama"
                  element={<ComingSoonInitiativePage initiativeName="kiswat_alkarama" />}
                />
                <Route
                  path="initiatives/taj-alwaqar"
                  element={<ComingSoonInitiativePage initiativeName="taj_alwaqar" />}
                />
                <Route
                  path="initiatives/dawat-athar"
                  element={<ComingSoonInitiativePage initiativeName="dawat_athar" />}
                />
                <Route
                  path="initiatives/iftar-alsaim"
                  element={<ComingSoonInitiativePage initiativeName="iftar_alsaim" />}
                />
                <Route path="families" element={<FamiliesPage />} />
                <Route path="families/:id" element={<FamilyCasePage />} />
                <Route
                  path="finance"
                  element={
                    <ProtectedRoute allowedRoles={['super_admin', 'finance_manager']}>
                      <FinancePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin"
                  element={
                    <ProtectedRoute allowedRoles={['super_admin', 'tech_support']}>
                      <AdminPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppLayout>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

function LoginPageWrapper() {
  const { session, isLoading } = useAuth()
  if (isLoading) return null
  if (session) return <Navigate to="/" replace />
  return <LoginPage />
}
