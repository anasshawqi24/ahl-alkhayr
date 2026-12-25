import React, { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Heart, Wallet, Settings,
  LogOut, Menu, X, Sprout, Sun,
  UserCircle, Building2, ChevronLeft, Headphones,
  Gift, Crown, Sparkles, Moon, Users
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { getInitiativePath, useUserInitiatives } from '@/hooks/useInitiatives'
import { cn, getInitials } from '@/lib/utils'
import { TECH_SUPPORT_WHATSAPP_URL, type UserRole } from '@/types'
import NotificationBell from '@/components/notifications/NotificationBell'

interface NavItem {
  to: string
  label: string
  icon: React.ReactNode
}

function getInitiativeIcon(name: string) {
  switch (name) {
    case 'thamarat_khayr':
      return <Sprout className="w-5 h-5" />
    case 'noor_alfajr':
      return <Sun className="w-5 h-5" />
    case 'kiswat_alkarama':
      return <Gift className="w-5 h-5" />
    case 'taj_alwaqar':
      return <Crown className="w-5 h-5" />
    case 'dawat_athar':
      return <Sparkles className="w-5 h-5" />
    case 'iftar_alsaim':
      return <Moon className="w-5 h-5" />
    default:
      return <Sprout className="w-5 h-5" />
  }
}

interface LayoutProps {
  children: React.ReactNode
}

export default function AppLayout({ children }: LayoutProps) {
  const { user, profile, role, signOut } = useAuth()
  const { accessibleInitiatives } = useUserInitiatives()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const navItems: NavItem[] = [
    {
      to: '/',
      label: 'الرئيسية',
      icon: <LayoutDashboard className="w-5 h-5" />,
    },
    ...accessibleInitiatives.map(({ initiative }) => ({
      to: getInitiativePath(initiative.name),
      label: initiative.name_ar,
      icon: getInitiativeIcon(initiative.name),
    })),
  ]

  // قاعدة الأسر: متاحة للمدير العام والعمليات وأعضاء المبادرات (غير ظاهرة للمالي أو الدعم الفني إلا إذا أضيفوا لمبادرة)
  if (
    role === 'super_admin' ||
    role === 'operations' ||
    accessibleInitiatives.length > 0
  ) {
    navItems.push({
      to: '/families',
      label: 'الأسر',
      icon: <Building2 className="w-5 h-5" />,
    })
  }

  // المالية: للمدير العام والمدير المالي فقط
  if (role === 'super_admin' || role === 'finance_manager') {
    navItems.push({
      to: '/finance',
      label: 'المالية',
      icon: <Wallet className="w-5 h-5" />,
    })
  }

  // الإدارة العامة للمدير العام / حسابات المستخدمين للدعم الفني
  if (role === 'super_admin') {
    navItems.push({
      to: '/admin',
      label: 'الإدارة',
      icon: <Settings className="w-5 h-5" />,
    })
  } else if (role === 'tech_support') {
    navItems.push({
      to: '/admin',
      label: 'الحسابات',
      icon: <Users className="w-5 h-5" />,
    })
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const roleLabels: Record<UserRole, string> = {
    super_admin: 'المدير العام · الإدارة العامة',
    tech_support: 'الدعم الفني · الإدارة العامة',
    finance_manager: 'المدير المالي · الإدارة العامة',
    operations: 'العمليات · الإدارة العامة',
    initiative_director: 'مدير المبادرة',
    initiative_deputy: 'نائب المدير',
    general_supervisor: 'مشرف عام',
    supervisor: 'مشرف',
  }

  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'المستخدم'
  const roleLabel = role ? roleLabels[role] : 'غير محدد'

  // العناصر الظاهرة في الشريط السفلي بحد أقصى 4 + أيقونة الدعم الفني الثابتة
  const bottomNavItems = navItems.slice(0, 4)

  return (
    <div className="min-h-screen min-h-dvh bg-gray-50 flex">
      {/* Overlay للجوال */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-0 right-0 h-full w-72 bg-white shadow-xl z-50 transition-transform duration-300',
          'flex flex-col border-l border-gray-100',
          sidebarOpen ? 'translate-x-0' : 'translate-x-full',
          'lg:translate-x-0 lg:static lg:shadow-none lg:border-l'
        )}
      >
        {/* رأس الـ Sidebar */}
        <div className="p-4 bg-gradient-to-br from-primary-700 to-primary-900 safe-top">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center">
                <Heart className="w-5 h-5 text-gold-300 fill-gold-300" />
              </div>
              <div>
                <h1 className="text-white font-bold text-base leading-none">أهل الخير</h1>
                <p className="text-primary-200 text-xs mt-0.5">نظام إدارة المبادرات</p>
              </div>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden text-white/70 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* بيانات المستخدم - قابلة للنقر لفتح الملف الشخصي */}
          <Link
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className="bg-white/10 hover:bg-white/20 transition-colors rounded-2xl p-3 flex items-center gap-3"
          >
            <UserAvatar avatarUrl={profile?.avatar_url} name={displayName} size="md" />
            <div className="min-w-0 flex-1">
              <p className="text-white font-medium text-sm truncate">{displayName}</p>
              <p className="text-primary-200 text-xs truncate">{roleLabel}</p>
            </div>
            <ChevronLeft className="w-4 h-4 text-white/70 shrink-0" />
          </Link>
        </div>

        {/* قائمة التنقل */}
        <nav className="flex-1 p-3 overflow-y-auto">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-sm font-medium',
                      isActive
                        ? 'bg-primary-50 text-primary-700 shadow-sm'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    )
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}

            {/* أيقونة الدعم الفني في القائمة الجانبية */}
            <li>
              <a
                href={TECH_SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              >
                <Headphones className="w-5 h-5 text-primary-600" />
                <span>الدعم الفني</span>
              </a>
            </li>
          </ul>
        </nav>

        {/* أسفل الـ Sidebar */}
        <div className="p-3 border-t border-gray-100 safe-bottom">
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-red-600
                       hover:bg-red-50 transition-all duration-200 text-sm font-medium"
          >
            <LogOut className="w-5 h-5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* المحتوى الرئيسي */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* شريط رأس الصفحة */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-gray-100 px-4 py-2.5 safe-top">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition-colors lg:hidden"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 lg:hidden">
                <Heart className="w-5 h-5 text-primary-600 fill-primary-600" />
                <span className="font-bold text-primary-800 text-sm">أهل الخير</span>
              </div>
            </div>

            <div className="flex items-center gap-2 mr-auto">
              <Link
                to="/profile"
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-gray-100 transition-colors"
                title="الملف الشخصي"
              >
                <UserAvatar avatarUrl={profile?.avatar_url} name={displayName} size="sm" dark />
                <div className="text-right max-w-[120px] sm:max-w-[180px]">
                  <p className="text-xs font-bold text-gray-800 truncate leading-tight">{displayName}</p>
                  <p className="text-[10px] text-gray-500 truncate leading-tight">{roleLabel}</p>
                </div>
              </Link>
              <NotificationBell />
            </div>
          </div>
        </header>

        {/* المحتوى */}
        <main className="flex-1 overflow-auto">
          <div className="max-w-5xl mx-auto p-4 pb-24 lg:pb-8">
            {children}
          </div>
        </main>

        {/* شريط التنقل السفلي (جوال) */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-bottom z-30 lg:hidden">
          <div className="flex items-center justify-around px-1 py-1">
            {bottomNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-0.5 px-2 py-2 rounded-xl transition-all duration-200 min-w-0',
                    isActive
                      ? 'text-primary-700'
                      : 'text-gray-500'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn('transition-transform', isActive && 'scale-110')}>
                      {item.icon}
                    </span>
                    <span className="text-[11px] font-medium truncate max-w-[64px]">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}

            {/* أيقونة الدعم الفني في الشريط السفلي */}
            <a
              href={TECH_SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noreferrer"
              className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-xl transition-all duration-200 text-gray-500 hover:text-primary-700"
            >
              <Headphones className="w-5 h-5" />
              <span className="text-[11px] font-medium">الدعم الفني</span>
            </a>
          </div>
        </nav>
      </div>
    </div>
  )
}

function UserAvatar({
  avatarUrl,
  name,
  size = 'md',
  dark = false,
}: {
  avatarUrl?: string | null
  name: string
  size?: 'sm' | 'md'
  dark?: boolean
}) {
  const sizeClass = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm'
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={cn(sizeClass, 'rounded-full object-cover shrink-0 border border-white/30')}
      />
    )
  }
  const initials = getInitials(name)
  return (
    <div
      className={cn(
        sizeClass,
        'rounded-full flex items-center justify-center shrink-0 font-bold',
        dark ? 'bg-primary-100 text-primary-700' : 'bg-gold-400/20 text-gold-300'
      )}
    >
      {initials || <UserCircle className="w-5 h-5" />}
    </div>
  )
}
