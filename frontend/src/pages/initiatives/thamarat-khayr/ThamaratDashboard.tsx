import { Link } from 'react-router-dom'
import {
  Sprout, Users, TrendingUp, Plus, ChevronLeft,
  Target, Award, AlertTriangle, Receipt, UserCog
} from 'lucide-react'
import { cn, formatAmount, formatNumber } from '@/lib/utils'
import { useThamaratContext, useThamaratStats } from '@/hooks/useThamaratStats'
import SuggestFamilyButton from '@/components/families/SuggestFamilyButton'

export default function ThamaratDashboard() {
  const {
    isSupervisor,
    isGeneralSupervisor,
    isSuperAdmin,
    isManagement,
    isDirector,
  } = useThamaratContext()
  const { stats, isLoading } = useThamaratStats()

  const canCollect = isSupervisor || isGeneralSupervisor || isManagement || isSuperAdmin

  return (
    <div className="space-y-5">
      {/* رأس الصفحة */}
      <div className="bg-gradient-to-br from-primary-700 to-primary-900 rounded-3xl p-5 text-white">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 bg-white/15 rounded-2xl flex items-center justify-center">
            <Sprout className="w-6 h-6 text-gold-300" />
          </div>
          <div>
            <h2 className="text-xl font-bold">ثمرة خير</h2>
            <p className="text-primary-200 text-xs">مبادرة المساهمات الشهرية (السهم 1,500 ر.ي)</p>
          </div>
        </div>

        {/* الهدف الشهري */}
        {!isLoading && stats && (
          <div className="bg-white/10 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-primary-200 text-xs">تحقيق الهدف الشهري</span>
              <PercentBadge percentage={stats.percentage} />
            </div>
            <div className="progress-bar bg-white/20">
              <div
                className={cn(
                  'progress-fill',
                  stats.percentage >= 100 ? 'bg-green-400' : 'bg-gold-400'
                )}
                style={{ width: `${Math.min(stats.percentage, 100)}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs text-primary-200">
              <span>المجموع: <span className="text-white font-bold num-ltr">{formatAmount(stats.totalDonated, 'YER')}</span></span>
              <span>الهدف: <span className="text-white font-bold num-ltr">{formatAmount(stats.monthlyGoal, 'YER')}</span></span>
            </div>
          </div>
        )}
      </div>

      {/* إحصائيات سريعة */}
      {!isLoading && stats && (
        <div className="grid grid-cols-2 gap-3">
          <div className="card text-center">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center mx-auto mb-2">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <p className="text-xl font-bold text-gray-900 num-ltr">{formatNumber(stats.totalContributors)}</p>
            <p className="text-xs text-gray-500">مساهم</p>
          </div>
          <div className="card text-center">
            <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center mx-auto mb-2">
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <p className="text-xl font-bold text-gray-900 num-ltr">{formatAmount(stats.totalDonated, 'YER')}</p>
            <p className="text-xs text-gray-500">إجمالي الشهر</p>
          </div>
        </div>
      )}

      {/* تنبيهات المساهمين المتأخرين */}
      {(isSupervisor || isGeneralSupervisor) && !isLoading && stats && stats.lateContributors > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0" />
          <div>
            <p className="text-sm font-medium text-orange-800">
              {stats.lateContributors} مساهم لم يتبرع منذ شهر
            </p>
            <Link to="contributors" className="text-xs text-orange-600 hover:underline">
              عرض القائمة ←
            </Link>
          </div>
        </div>
      )}

      {/* إجراءات سريعة */}
      <section>
        <h3 className="text-base font-bold text-gray-800 mb-3">إجراءات سريعة</h3>
        <div className="space-y-3">
          {canCollect && (
            <Link
              to="donations/add"
              className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98 border-primary-100"
            >
              <div className="w-12 h-12 bg-primary-50 rounded-2xl flex items-center justify-center shrink-0">
                <Plus className="w-6 h-6 text-primary-600" />
              </div>
              <div>
                <p className="font-bold text-gray-800">تسجيل تبرع جديد</p>
                <p className="text-xs text-gray-500">إضافة مساهمة لأحد المساهمين</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 mr-auto" />
            </Link>
          )}

          {canCollect && (
            <Link
              to="donations"
              className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
            >
              <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center shrink-0">
                <Receipt className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="font-bold text-gray-800">سجل التبرعات</p>
                <p className="text-xs text-gray-500">عرض الواردات والأسهم والمرفقات</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 mr-auto" />
            </Link>
          )}

          {canCollect && (
            <Link
              to="contributors"
              className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
            >
              <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="font-bold text-gray-800">المساهمون</p>
                <p className="text-xs text-gray-500">
                  {isSupervisor ? 'مساهمونك' : 'قائمة جميع المساهمين'}
                </p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 mr-auto" />
            </Link>
          )}

          {canCollect && (
            <Link
              to="contributors/add"
              className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
            >
              <div className="w-12 h-12 bg-yellow-50 rounded-2xl flex items-center justify-center shrink-0">
                <Award className="w-6 h-6 text-yellow-600" />
              </div>
              <div>
                <p className="font-bold text-gray-800">إضافة مساهم جديد</p>
                <p className="text-xs text-gray-500">تسجيل مساهم في المبادرة</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 mr-auto" />
            </Link>
          )}

          {(isManagement || isGeneralSupervisor) && (
            <Link
              to="supervisors"
              className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
            >
              <div className="w-12 h-12 bg-purple-50 rounded-2xl flex items-center justify-center shrink-0">
                <Target className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="font-bold text-gray-800">لوحة المشرفين</p>
                <p className="text-xs text-gray-500">متابعة أداء المشرفين والأهداف</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 mr-auto" />
            </Link>
          )}

          {isDirector && (
            <Link
              to="team"
              className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
            >
              <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center shrink-0">
                <UserCog className="w-6 h-6 text-gray-700" />
              </div>
              <div>
                <p className="font-bold text-gray-800">إدارة المشرفين والفريق</p>
                <p className="text-xs text-gray-500">إضافة مشرفين جدد لثمرة خير وإدارة أدوارهم</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-gray-400 mr-auto" />
            </Link>
          )}
        </div>
      </section>

      {/* زر اقتراح أسرة */}
      <SuggestFamilyButton variant="banner" />
    </div>
  )
}

function PercentBadge({ percentage }: { percentage: number }) {
  return (
    <span
      className={cn(
        'text-sm font-bold num-ltr px-2 py-0.5 rounded-full',
        percentage >= 100
          ? 'bg-green-400/20 text-green-300'
          : 'bg-red-400/20 text-red-300'
      )}
    >
      {percentage}%
    </span>
  )
}
