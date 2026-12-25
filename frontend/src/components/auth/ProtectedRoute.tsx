import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { TECH_SUPPORT_WHATSAPP_URL, type UserRole } from '@/types'
import ForcePasswordChangePage from '@/pages/auth/ForcePasswordChangePage'
import { Loader2, LogOut, ShieldAlert } from 'lucide-react'

interface ProtectedRouteProps {
  children: React.ReactNode
  allowedRoles?: UserRole[]
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { session, profile, isLoading, signOut } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary-600 mx-auto mb-3" />
          <p className="text-gray-500 text-sm">جاري التحميل...</p>
        </div>
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (profile && !profile.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="card max-w-sm w-full text-center space-y-4">
          <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-lg font-bold text-gray-800">الحساب معطّل</h2>
          <p className="text-sm text-gray-500">
            تم تعطيل حسابك حاليًا. للاستفسار يرجى التواصل مع الدعم الفني.
          </p>
          <div className="flex flex-col gap-2">
            <a
              href={TECH_SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noreferrer"
              className="btn-primary w-full"
            >
              التواصل مع الدعم الفني
            </a>
            <button onClick={() => signOut()} className="btn-secondary w-full text-red-600">
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (profile?.must_change_password) {
    return <ForcePasswordChangePage />
  }

  if (allowedRoles && profile && !allowedRoles.includes(profile.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return <>{children}</>
}
