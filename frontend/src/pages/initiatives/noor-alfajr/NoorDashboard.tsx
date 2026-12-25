import { Link } from 'react-router-dom'
import {
  Sun, Users, UserCheck, BarChart3, ShieldCheck,
  ChevronLeft, ClipboardCheck, UserCog
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useNoorContext, getTodayDateString } from '@/hooks/useNoorAlFajr'
import { formatNumber } from '@/lib/utils'
import SuggestFamilyButton from '@/components/families/SuggestFamilyButton'

export default function NoorDashboard() {
  const { user } = useAuth()
  const {
    initiative,
    noorRole,
    isManagement,
    isGeneralSupervisor,
    isSupervisor,
    isSuperAdmin,
    isDirector,
  } = useNoorContext()

  const today = getTodayDateString()

  const { data: stats } = useQuery({
    queryKey: ['noor-stats', initiative?.id, today],
    queryFn: async () => {
      if (!initiative) return null
      const [{ count: memberCount }, { data: todayLogs }, { count: pendingAssignments }] = await Promise.all([
        supabase
          .from('fajr_members')
          .select('*', { count: 'exact', head: true })
          .eq('initiative_id', initiative.id)
          .eq('is_active', true),
        supabase
          .from('fajr_wake_logs')
          .select('status')
          .eq('initiative_id', initiative.id)
          .eq('log_date', today),
        user
          ? supabase
              .from('fajr_supervisor_assignments')
              .select('*', { count: 'exact', head: true })
              .eq('initiative_id', initiative.id)
              .eq('general_supervisor_id', user.id)
              .eq('status', 'pending')
          : Promise.resolve({ count: 0 }),
      ])

      const awakeToday = (todayLogs ?? []).filter((l) => l.status === 'awake').length
      const totalLogged = (todayLogs ?? []).length
      const rateToday = totalLogged > 0 ? Math.round((awakeToday / totalLogged) * 100) : 0

      return {
        memberCount: memberCount ?? 0,
        awakeToday,
        totalLogged,
        rateToday,
        pendingAssignments: pendingAssignments ?? 0,
      }
    },
    enabled: !!initiative,
  })

  const canFollowMembers = isSupervisor || isSuperAdmin || isDirector

  return (
    <div className="space-y-5">
      {/* الترويسة */}
      <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-3xl p-5 text-white">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center">
            <Sun className="w-7 h-7 text-yellow-100" />
          </div>
          <div>
            <h2 className="text-xl font-bold">نور الفجر</h2>
            <p className="text-amber-100 text-xs">مبادرة إيقاظ الأعضاء لصلاة الفجر</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 bg-white/15 rounded-2xl p-3 text-center">
          <div>
            <p className="text-lg font-bold num-ltr">{formatNumber(stats?.memberCount ?? 0)}</p>
            <p className="text-[11px] text-amber-100">إجمالي الأعضاء</p>
          </div>
          <div>
            <p className="text-lg font-bold num-ltr">{formatNumber(stats?.awakeToday ?? 0)}</p>
            <p className="text-[11px] text-amber-100">استيقظ اليوم</p>
          </div>
          <div>
            <p className="text-lg font-bold num-ltr">{stats?.rateToday ?? 0}%</p>
            <p className="text-[11px] text-amber-100">نسبة اليوم</p>
          </div>
        </div>
      </div>

      {/* تنبيه طلبات الإشراف العام */}
      {(isGeneralSupervisor || noorRole === 'general_supervisor') && (stats?.pendingAssignments ?? 0) > 0 && (
        <Link
          to="general-supervisor"
          className="block bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900 font-medium"
        >
          لديك {stats?.pendingAssignments} طلب تكليف بمتابعة مشرفين — اضغط للقبول أو الرفض ←
        </Link>
      )}

      {/* الإجراءات */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-gray-800">المتابعة والإدارة</h3>

        {/* متابعة الأعضاء اليومية (للمشرف والمشرف العام) */}
        {canFollowMembers && (
          <Link
            to="wake-up"
            className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98 border-amber-200 bg-amber-50/30"
          >
            <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-6 h-6 text-amber-700" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800">متابعة أعضائي اليوم</p>
              <p className="text-xs text-gray-500">تسجيل الاستيقاظ (أخضر / أحمر / أصفر) ورفع التقرير اليومي</p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        )}

        {/* لوحة المشرف العام */}
        {(isGeneralSupervisor || isSuperAdmin) && (
          <Link
            to="general-supervisor"
            className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
          >
            <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-indigo-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800">لوحة المشرف العام</p>
              <p className="text-xs text-gray-500">قبول/رفض المشرفين ورفع تقارير الأداء للإدارة</p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        )}

        {/* متابعة استيقاظ المشرفين والنائب (للإدارة: المدير والنائب والمدير العام) */}
        {isManagement && (
          <Link
            to="supervisors-wake"
            className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
          >
            <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6 text-green-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800">متابعة استيقاظ المشرفين</p>
              <p className="text-xs text-gray-500">متابعة استيقاظ المشرفين{isDirector ? ' والنائب' : ''} لصلاة الفجر</p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        )}

        {/* المجموعات وإحصائيات الأعضاء (للإدارة والمشرف العام) */}
        {(isManagement || isGeneralSupervisor) && (
          <Link
            to="groups"
            className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
          >
            <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center shrink-0">
              <BarChart3 className="w-6 h-6 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800">المجموعات وإحصائيات الأعضاء</p>
              <p className="text-xs text-gray-500">عرض المشرفين وأعضائهم ونسب الاستيقاظ</p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        )}

        {/* إدارة الأعضاء (المدير والنائب — النائب بدون حذف) */}
        {isManagement && (
          <Link
            to="members"
            className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
          >
            <div className="w-12 h-12 bg-purple-50 rounded-2xl flex items-center justify-center shrink-0">
              <Users className="w-6 h-6 text-purple-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800">إدارة الأعضاء</p>
              <p className="text-xs text-gray-500">
                {isDirector ? 'إضافة وتعديل وحذف الأعضاء وتوزيعهم' : 'إضافة وتعديل الأعضاء وتوزيعهم'}
              </p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        )}

        {/* إدارة المشرفين والتكليفات (للإدارة) */}
        {isManagement && (
          <Link
            to="manage-supervisors"
            className="card flex items-center gap-4 hover:shadow-md transition-all active:scale-98"
          >
            <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center shrink-0">
              <UserCog className="w-6 h-6 text-gray-700" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800">المشرفون والمشرف العام</p>
              <p className="text-xs text-gray-500">إدارة المشرفين وتوزيعهم وتقارير المشرف العام</p>
            </div>
            <ChevronLeft className="w-4 h-4 text-gray-400 shrink-0" />
          </Link>
        )}
      </section>

      <SuggestFamilyButton variant="banner" />
    </div>
  )
}
