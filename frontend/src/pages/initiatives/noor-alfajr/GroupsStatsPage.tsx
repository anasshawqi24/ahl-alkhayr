import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, ChevronDown, ChevronUp, Users, CheckCircle2, Clock } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useNoorContext, getTodayDateString } from '@/hooks/useNoorAlFajr'
import { cn } from '@/lib/utils'
import type { FajrMember, FajrWakeLog, FajrDailyReport } from '@/types'

interface MemberStats {
  member: FajrMember
  awake: number
  asleep: number
  phoneOff: number
  totalLogs: number
  rate: number
  todayStatus?: string
}

interface SupervisorGroup {
  supervisorId: string
  supervisorName: string
  supervisorPhone: string | null
  members: MemberStats[]
  totalAwake: number
  totalAsleep: number
  totalPhoneOff: number
  groupRate: number
  todayReport?: FajrDailyReport
}

export default function GroupsStatsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative, isManagement, isGeneralSupervisor } = useNoorContext()
  const [expandedSupId, setExpandedSupId] = useState<string | null>(null)
  const today = getTodayDateString()

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['noor-groups', initiative?.id, user?.id, isManagement, isGeneralSupervisor],
    queryFn: async (): Promise<SupervisorGroup[]> => {
      if (!initiative || !user) return []

      // 1. إذا كان مشرفًا عامًا فقط: نجلب المشرفين المقبولين تحته
      let allowedSupervisorIds: Set<string> | null = null
      if (!isManagement && isGeneralSupervisor) {
        const { data: assignments } = await supabase
          .from('fajr_supervisor_assignments')
          .select('supervisor_id')
          .eq('initiative_id', initiative.id)
          .eq('general_supervisor_id', user.id)
          .eq('status', 'accepted')
        allowedSupervisorIds = new Set((assignments ?? []).map((a) => a.supervisor_id))
        if (allowedSupervisorIds.size === 0) return []
      }

      // 2. جلب الأعضاء والسجلات والتقارير اليومية وأعضاء فريق نور الفجر فقط
      const [{ data: members }, { data: logs }, { data: todayReports }, { data: initMembers }] = await Promise.all([
        supabase
          .from('fajr_members')
          .select('*')
          .eq('initiative_id', initiative.id)
          .eq('is_active', true)
          .order('full_name'),
        supabase
          .from('fajr_wake_logs')
          .select('*')
          .eq('initiative_id', initiative.id),
        supabase
          .from('fajr_daily_reports')
          .select('*')
          .eq('initiative_id', initiative.id)
          .eq('report_date', today),
        supabase
          .from('initiative_members')
          .select('user_id, profiles!initiative_members_user_id_fkey(id, full_name, phone)')
          .eq('initiative_id', initiative.id)
          .eq('is_active', true),
      ])

      const profileMap = new Map<string, { full_name: string; phone: string | null }>()
      for (const m of initMembers ?? []) {
        const p = m.profiles as unknown as { id: string; full_name: string; phone: string | null } | null
        if (p) profileMap.set(m.user_id, { full_name: p.full_name, phone: p.phone })
      }

      const reportMap = new Map<string, FajrDailyReport>()
      for (const r of (todayReports ?? []) as FajrDailyReport[]) {
        reportMap.set(r.supervisor_id, r)
      }

      // تجميع السجلات لكل عضو
      const logsByMember = new Map<string, FajrWakeLog[]>()
      for (const l of (logs ?? []) as FajrWakeLog[]) {
        const arr = logsByMember.get(l.member_id) ?? []
        arr.push(l)
        logsByMember.set(l.member_id, arr)
      }

      // تجميع الأعضاء حسب المشرف
      const supMembersMap = new Map<string, MemberStats[]>()
      for (const m of (members ?? []) as FajrMember[]) {
        if (allowedSupervisorIds && !allowedSupervisorIds.has(m.supervisor_id)) continue

        const mLogs = logsByMember.get(m.id) ?? []
        const awake = mLogs.filter((l) => l.status === 'awake').length
        const asleep = mLogs.filter((l) => l.status === 'asleep').length
        const phoneOff = mLogs.filter((l) => l.status === 'phone_off').length
        const totalLogs = mLogs.length
        const rate = totalLogs > 0 ? Math.round((awake / totalLogs) * 100) : 0
        const todayLog = mLogs.find((l) => l.log_date === today)

        const arr = supMembersMap.get(m.supervisor_id) ?? []
        arr.push({
          member: m,
          awake,
          asleep,
          phoneOff,
          totalLogs,
          rate,
          todayStatus: todayLog?.status,
        })
        supMembersMap.set(m.supervisor_id, arr)
      }

      const result: SupervisorGroup[] = []
      for (const [supId, memberStats] of supMembersMap.entries()) {
        const prof = profileMap.get(supId)
        const totalAwake = memberStats.reduce((s, x) => s + x.awake, 0)
        const totalAsleep = memberStats.reduce((s, x) => s + x.asleep, 0)
        const totalPhoneOff = memberStats.reduce((s, x) => s + x.phoneOff, 0)
        const total = totalAwake + totalAsleep + totalPhoneOff
        const groupRate = total > 0 ? Math.round((totalAwake / total) * 100) : 0

        result.push({
          supervisorId: supId,
          supervisorName: prof?.full_name ?? 'مشرف',
          supervisorPhone: prof?.phone ?? null,
          members: memberStats,
          totalAwake,
          totalAsleep,
          totalPhoneOff,
          groupRate,
          todayReport: reportMap.get(supId),
        })
      }

      return result.sort((a, b) => b.groupRate - a.groupRate)
    },
    enabled: !!initiative && !!user,
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-gray-800">المجموعات وإحصائيات الأعضاء</h2>
          <p className="text-xs text-gray-500">اضغط على اسم المشرف لعرض أعضائه وإحصائياتهم</p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-24 bg-gray-100" />)}
        </div>
      ) : groups.length === 0 ? (
        <div className="card text-center py-14 text-gray-400">
          <Users className="w-10 h-10 mx-auto mb-2 text-gray-300" />
          <p className="text-sm">لا توجد مجموعات أو أعضاء مسندون بعد</p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const isExpanded = expandedSupId === g.supervisorId
            return (
              <div key={g.supervisorId} className="card p-0 overflow-hidden">
                {/* رأس مجموعة المشرف */}
                <button
                  onClick={() => setExpandedSupId(isExpanded ? null : g.supervisorId)}
                  className="w-full p-4 text-right hover:bg-gray-50/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center shrink-0 font-bold text-amber-700">
                      {g.supervisorName[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-sm text-gray-800 truncate">{g.supervisorName}</p>
                        {g.todayReport ? (
                          <span className="badge badge-green text-[10px] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> رفع اليوم
                          </span>
                        ) : (
                          <span className="badge badge-yellow text-[10px] inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> لم يرفع
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {g.members.length} عضو · 🟢 {g.totalAwake} · 🔴 {g.totalAsleep} · 🟡 {g.totalPhoneOff}
                      </p>
                    </div>
                    <span className={cn(
                      'text-sm font-bold num-ltr px-2 py-0.5 rounded-full',
                      g.groupRate >= 75 ? 'bg-green-100 text-green-700' :
                      g.groupRate >= 40 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                    )}>
                      {g.groupRate}%
                    </span>
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                  </div>
                </button>

                {/* قائمة الأعضاء تحت المشرف */}
                {isExpanded && (
                  <div className="border-t border-gray-100 bg-gray-50/50 p-3 space-y-2">
                    {g.todayReport?.notes && (
                      <div className="bg-white rounded-xl p-2.5 text-xs text-gray-600 border border-gray-100">
                        <span className="font-bold text-gray-700">ملاحظة تقرير اليوم: </span>
                        {g.todayReport.notes}
                      </div>
                    )}
                    {g.members.map((m) => (
                      <div key={m.member.id} className="bg-white rounded-xl p-3 border border-gray-100 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-xs text-gray-800 truncate">{m.member.full_name}</p>
                            {m.todayStatus && (
                              <span className="text-[10px]">
                                {m.todayStatus === 'awake' ? '🟢' : m.todayStatus === 'asleep' ? '🔴' : '🟡'}
                              </span>
                            )}
                          </div>
                          {m.member.phone && (
                            <p className="text-[11px] text-gray-400 num-ltr">{m.member.phone}</p>
                          )}
                        </div>
                        <div className="text-left shrink-0">
                          <p className="text-xs font-bold text-gray-800 num-ltr">{m.rate}% التزام</p>
                          <p className="text-[11px] text-gray-500 num-ltr">
                            🟢 {m.awake} · 🔴 {m.asleep} · 🟡 {m.phoneOff}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
