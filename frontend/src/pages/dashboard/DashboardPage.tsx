import React from 'react'
import { Link } from 'react-router-dom'
import {
  Sprout, Building2, Wallet, Users, TrendingUp, AlertCircle,
  Shield, UserPlus, Sun, ChevronLeft, UserCircle, Gift, Crown,
  Sparkles, Moon, Headphones
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { cn, formatAmount, formatNumber, getPercentageColor, getInitials } from '@/lib/utils'
import SuggestFamilyButton from '@/components/families/SuggestFamilyButton'
import { useDashboardStats } from '@/hooks/useDashboardStats'
import { getInitiativePath, useUserInitiatives } from '@/hooks/useInitiatives'
import { INITIATIVE_ROLE_LABELS, SYSTEM_ROLE_LABELS } from '@/types'

export default function DashboardPage() {
  const { user, profile, role, profileError } = useAuth()
  const { stats, isLoading } = useDashboardStats()
  const { accessibleInitiatives, isLoading: initiativesLoading } = useUserInitiatives()

  const greeting = getGreeting()
  const isSuperAdmin = role === 'super_admin'
  const isTechSupport = role === 'tech_support'
  const isFinance = role === 'finance_manager'
  const isOperations = role === 'operations'
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'مستخدم'

  const showFamiliesShortcut =
    isSuperAdmin || isOperations || accessibleInitiatives.length > 0

  return (
    <div className="space-y-6">
      {/* الترحيب + رابط الملف الشخصي */}
      <Link
        to="/profile"
        className="block bg-gradient-to-br from-primary-700 to-primary-900 rounded-3xl p-5 text-white hover:shadow-lg transition-shadow"
      >
        <div className="flex items-center gap-3.5">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={displayName}
              className="w-14 h-14 rounded-2xl object-cover border-2 border-white/30 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-lg font-bold text-gold-300 shrink-0">
              {getInitials(displayName) || <UserCircle className="w-7 h-7" />}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-primary-200 text-xs mb-0.5">{greeting}</p>
            <h2 className="text-xl font-bold truncate">{displayName}</h2>
            <p className="text-primary-200 text-xs mt-0.5">
              {role ? (SYSTEM_ROLE_LABELS[role] ?? '') : 'اضغط لعرض الملف الشخصي'}
            </p>
          </div>
          <ChevronLeft className="w-5 h-5 text-white/60 shrink-0" />
        </div>
      </Link>

      {/* تنبيه إذا لم يكن الدور محددًا */}
      {!profile && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800 space-y-1">
          <p className="font-bold">لم يكتمل ربط ملفك الشخصي بجدول <span className="font-mono">profiles</span> بعد — تأكد من تشغيل ملفات SQL ثم حدّث الصفحة.</p>
          {profileError && (
            <p className="text-red-700 font-mono text-[11px]" dir="ltr">{profileError}</p>
          )}
        </div>
      )}

      {/* إجراءات الإدارة العليا للمدير العام */}
      {isSuperAdmin && (
        <section>
          <h3 className="text-base font-bold text-gray-800 mb-3">إدارة النظام</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              to="/admin"
              className="card flex items-center gap-3.5 hover:shadow-md transition-all active:scale-98 border-primary-100 bg-primary-50/40"
            >
              <div className="w-11 h-11 bg-primary-600 text-white rounded-2xl flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-gray-800">إضافة وإدارة المستخدمين</p>
                <p className="text-xs text-gray-500">الإدارة العامة وفرق المبادرات</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
            </Link>

            <Link
              to="/finance"
              className="card flex items-center gap-3.5 hover:shadow-md transition-all active:scale-98"
            >
              <div className="w-11 h-11 bg-green-600 text-white rounded-2xl flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-gray-800">الإدارة المالية والصندوق</p>
                <p className="text-xs text-gray-500">تقارير الواردات وطرق الدفع</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
            </Link>
          </div>
        </section>
      )}

      {/* لوحة الدعم الفني */}
      {isTechSupport && (
        <section>
          <h3 className="text-base font-bold text-gray-800 mb-3">الدعم الفني وحسابات المستخدمين</h3>
          <Link
            to="/admin"
            className="card flex items-center gap-3.5 hover:shadow-md transition-all active:scale-98 border-primary-100 bg-primary-50/40"
          >
            <div className="w-11 h-11 bg-primary-600 text-white rounded-2xl flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm text-gray-800">إدارة حسابات المستخدمين</p>
              <p className="text-xs text-gray-500">
                {!isLoading && stats ? `${formatNumber(stats.totalUsers)} حساب مسجل — عرض الأدوار وتحديث البيانات وإعادة التعيين` : 'عرض الحسابات وتحديث البيانات وإعادة تعيين كلمة المرور'}
              </p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        </section>
      )}

      {/* الإحصائيات السريعة (تظهر فقط لمن له صلاحية عليها) */}
      {!isLoading && stats && (stats.canSeeFinanceStats || stats.canSeePendingCases) && (
        <div className="grid grid-cols-2 gap-3">
          {stats.canSeeFinanceStats && (
            <>
              <StatCard
                label="إجمالي المساهمين"
                value={formatNumber(stats.totalContributors)}
                icon={<Users className="w-5 h-5" />}
                color="blue"
              />
              <StatCard
                label="المبلغ المجموع"
                value={formatAmount(stats.totalDonated, 'YER')}
                icon={<TrendingUp className="w-5 h-5" />}
                color="green"
              />
              <StatCard
                label="هدف الشهر"
                value={formatAmount(stats.monthlyGoal, 'YER')}
                icon={<Wallet className="w-5 h-5" />}
                color="gold"
              />
            </>
          )}
          {stats.canSeePendingCases && (
            <StatCard
              label="الحالات المعلقة"
              value={formatNumber(stats.pendingCases)}
              icon={<AlertCircle className="w-5 h-5" />}
              color="red"
            />
          )}
        </div>
      )}

      {/* المبادرات المصرح بها للمستخدم فقط */}
      {!initiativesLoading && accessibleInitiatives.length > 0 && (
        <section>
          <h3 className="text-base font-bold text-gray-800 mb-3">المبادرات</h3>
          <div className="space-y-3">
            {accessibleInitiatives.map(({ initiative, role: initRole }) => {
              const path = getInitiativePath(initiative.name)
              const isComingSoon = Boolean((initiative.settings as Record<string, unknown>)?.coming_soon)

              if (initiative.name === 'thamarat_khayr') {
                return (
                  <InitiativeCard
                    key={initiative.id}
                    name={initiative.name_ar}
                    description="مبادرة المساهمات الشهرية"
                    to={path}
                    icon={<Sprout className="w-6 h-6 text-primary-600" />}
                    percentage={stats?.thamaratPercentage ?? 0}
                    isLoading={isLoading}
                  />
                )
              }

              const visual = getInitiativeVisual(initiative.name)

              return (
                <Link
                  key={initiative.id}
                  to={path}
                  className={cn(
                    'card flex items-center gap-4 hover:shadow-md transition-shadow active:scale-98',
                    visual.border
                  )}
                >
                  <div className={cn('w-12 h-12 rounded-2xl flex items-center justify-center shrink-0', visual.bg)}>
                    {visual.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="font-bold text-gray-800 truncate">{initiative.name_ar}</p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {initRole !== 'super_admin' && (
                          <span className="badge badge-blue text-[10px]">
                            {INITIATIVE_ROLE_LABELS[initRole]}
                          </span>
                        )}
                        <span className={cn('badge text-[10px]', isComingSoon ? 'badge-yellow' : 'badge-green')}>
                          {isComingSoon
                            ? (initiative.type === 'seasonal' ? 'موسمية · قريبًا' : 'دائمة · قريبًا')
                            : 'نشطة'}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 truncate">
                      {initiative.description || (initiative.type === 'seasonal' ? 'مبادرة موسمية' : 'مبادرة دائمة')}
                    </p>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* رسالة إذا لم يُضف المستخدم لأي مبادرة وليس من الإدارة العليا */}
      {!initiativesLoading &&
        accessibleInitiatives.length === 0 &&
        !isSuperAdmin &&
        !isTechSupport &&
        !isFinance &&
        !isOperations && (
          <div className="card text-center py-8 text-gray-500 text-sm">
            لم يتم إضافتك إلى أي مبادرة بعد. عند إضافتك من إدارة أي مبادرة ستظهر لك هنا تلقائيًا.
          </div>
        )}

      {/* الوصول السريع */}
      <section>
        <h3 className="text-base font-bold text-gray-800 mb-3">الوصول السريع</h3>
        <div className="grid grid-cols-2 gap-3">
          {showFamiliesShortcut && (
            <Link
              to="/families"
              className="card flex items-center gap-3 hover:shadow-md transition-shadow active:scale-98"
            >
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-blue-600" />
              </div>
              <span className="font-medium text-sm text-gray-700">قاعدة الأسر</span>
            </Link>
          )}
          <div className={cn(!showFamiliesShortcut && 'col-span-2')}>
            <SuggestFamilyButton variant="card" />
          </div>
          {isFinance && (
            <Link
              to="/finance"
              className="card flex items-center gap-3 hover:shadow-md transition-shadow active:scale-98 col-span-2"
            >
              <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-green-600" />
              </div>
              <span className="font-medium text-sm text-gray-700">الإدارة المالية والصندوق</span>
            </Link>
          )}
        </div>
      </section>
    </div>
  )
}

function getInitiativeVisual(name: string) {
  switch (name) {
    case 'noor_alfajr':
      return {
        icon: <Sun className="w-6 h-6 text-amber-600" />,
        bg: 'bg-amber-50',
        border: 'border-amber-100',
      }
    case 'kiswat_alkarama':
      return {
        icon: <Gift className="w-6 h-6 text-rose-600" />,
        bg: 'bg-rose-50',
        border: 'border-rose-100',
      }
    case 'taj_alwaqar':
      return {
        icon: <Crown className="w-6 h-6 text-purple-600" />,
        bg: 'bg-purple-50',
        border: 'border-purple-100',
      }
    case 'dawat_athar':
      return {
        icon: <Sparkles className="w-6 h-6 text-indigo-600" />,
        bg: 'bg-indigo-50',
        border: 'border-indigo-100',
      }
    case 'iftar_alsaim':
      return {
        icon: <Moon className="w-6 h-6 text-emerald-600" />,
        bg: 'bg-emerald-50',
        border: 'border-emerald-100',
      }
    default:
      return {
        icon: <Sprout className="w-6 h-6 text-primary-600" />,
        bg: 'bg-primary-50',
        border: 'border-primary-100',
      }
  }
}

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string
  value: string
  icon: React.ReactNode
  color: 'blue' | 'green' | 'gold' | 'red'
}) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    gold: 'bg-yellow-50 text-yellow-600',
    red: 'bg-red-50 text-red-600',
  }

  return (
    <div className="card">
      <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center mb-3', colors[color])}>
        {icon}
      </div>
      <p className="text-lg font-bold text-gray-900 num-ltr">{value}</p>
      <p className="text-xs text-gray-500 mt-0.5">{label}</p>
    </div>
  )
}

function InitiativeCard({
  name,
  description,
  to,
  icon,
  percentage,
  isLoading,
}: {
  name: string
  description: string
  to: string
  icon: React.ReactNode
  percentage: number
  isLoading: boolean
}) {
  const colors = getPercentageColor(percentage)

  return (
    <Link to={to} className="card flex items-center gap-4 hover:shadow-md transition-shadow active:scale-98">
      <div className="w-12 h-12 bg-primary-50 rounded-2xl flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <p className="font-bold text-gray-800">{name}</p>
          {!isLoading && (
            <span className={cn('text-sm font-bold num-ltr', colors.text)}>
              {percentage}%
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 mb-2">{description}</p>
        {!isLoading && (
          <div className="progress-bar">
            <div
              className={cn('progress-fill', colors.bg)}
              style={{ width: `${Math.min(percentage, 100)}%` }}
            />
          </div>
        )}
      </div>
    </Link>
  )
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return 'صباح الخير 🌅'
  if (hour >= 12 && hour < 17) return 'مساء الخير ☀️'
  if (hour >= 17 && hour < 21) return 'مساء النور 🌆'
  return 'مساء الخير 🌙'
}
