import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Phone, Send, CheckCircle2, Loader2, Calendar } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useNoorContext, getTodayDateString } from '@/hooks/useNoorAlFajr'
import WakeStatusButtons from './WakeStatusButtons'
import type { FajrMember, FajrWakeLog, FajrWakeStatus, FajrDailyReport } from '@/types'
import toast from 'react-hot-toast'

export default function DailyWakeUpPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative } = useNoorContext()
  const queryClient = useQueryClient()

  const [selectedDate, setSelectedDate] = useState(getTodayDateString())
  const [reportNotes, setReportNotes] = useState('')

  // جلب الأعضاء التابعين للمشرف الحالي
  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ['fajr-my-members', user?.id, initiative?.id],
    queryFn: async () => {
      if (!initiative || !user) return []
      const { data } = await supabase
        .from('fajr_members')
        .select('*')
        .eq('initiative_id', initiative.id)
        .eq('supervisor_id', user.id)
        .eq('is_active', true)
        .order('full_name')
      return (data ?? []) as FajrMember[]
    },
    enabled: !!initiative && !!user,
  })

  // جلب سجلات الإيقاظ لليوم المحدد
  const { data: logs = [] } = useQuery({
    queryKey: ['fajr-wake-logs', user?.id, selectedDate],
    queryFn: async () => {
      if (!user) return []
      const { data } = await supabase
        .from('fajr_wake_logs')
        .select('*')
        .eq('supervisor_id', user.id)
        .eq('log_date', selectedDate)
      return (data ?? []) as FajrWakeLog[]
    },
    enabled: !!user,
  })

  // جلب التقرير اليومي المرفوع إن وجد
  const { data: existingReport } = useQuery({
    queryKey: ['fajr-daily-report', user?.id, selectedDate],
    queryFn: async () => {
      if (!user) return null
      const { data } = await supabase
        .from('fajr_daily_reports')
        .select('*')
        .eq('supervisor_id', user.id)
        .eq('report_date', selectedDate)
        .maybeSingle()
      return data as FajrDailyReport | null
    },
    enabled: !!user,
  })

  useEffect(() => {
    setReportNotes(existingReport?.notes ?? '')
  }, [existingReport])

  const statusMap = new Map<string, FajrWakeStatus>()
  for (const log of logs) {
    statusMap.set(log.member_id, log.status)
  }

  // تسجيل/تحديث حالة استيقاظ عضو
  const setWakeStatus = useMutation({
    mutationFn: async ({ memberId, status }: { memberId: string; status: FajrWakeStatus }) => {
      if (!initiative || !user) throw new Error('البيانات غير مكتملة')
      const { error } = await supabase
        .from('fajr_wake_logs')
        .upsert(
          {
            initiative_id: initiative.id,
            member_id: memberId,
            supervisor_id: user.id,
            log_date: selectedDate,
            status,
            recorded_by: user.id,
          },
          { onConflict: 'member_id,log_date' }
        )
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fajr-wake-logs', user?.id, selectedDate] })
      queryClient.invalidateQueries({ queryKey: ['noor-stats'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر حفظ الحالة'),
  })

  // حساب الإحصائيات
  const awakeCount = members.filter((m) => statusMap.get(m.id) === 'awake').length
  const asleepCount = members.filter((m) => statusMap.get(m.id) === 'asleep').length
  const phoneOffCount = members.filter((m) => statusMap.get(m.id) === 'phone_off').length
  const pendingCount = members.length - (awakeCount + asleepCount + phoneOffCount)

  // رفع التقرير اليومي للإدارة
  const submitDailyReport = useMutation({
    mutationFn: async () => {
      if (!initiative || !user) throw new Error('البيانات غير مكتملة')
      const { error } = await supabase
        .from('fajr_daily_reports')
        .upsert(
          {
            initiative_id: initiative.id,
            supervisor_id: user.id,
            report_date: selectedDate,
            total_members: members.length,
            awake_count: awakeCount,
            asleep_count: asleepCount,
            phone_off_count: phoneOffCount,
            notes: reportNotes.trim() || null,
            submitted_at: new Date().toISOString(),
          },
          { onConflict: 'supervisor_id,report_date' }
        )
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم رفع التقرير اليومي للإدارة بنجاح ✅')
      queryClient.invalidateQueries({ queryKey: ['fajr-daily-report', user?.id, selectedDate] })
      queryClient.invalidateQueries({ queryKey: ['noor-groups'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر رفع التقرير'),
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-gray-800">متابعة الأعضاء لصلاة الفجر</h2>
            <p className="text-xs text-gray-500">{members.length} عضو في مجموعتك</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5">
          <Calendar className="w-4 h-4 text-gray-400" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-xs bg-transparent focus:outline-none num-ltr"
            dir="ltr"
          />
        </div>
      </div>

      {/* ملخص الحالة اليومية */}
      <div className="grid grid-cols-4 gap-2">
        <div className="card p-2.5 text-center bg-green-50 border-green-100">
          <p className="text-lg font-bold text-green-700 num-ltr">{awakeCount}</p>
          <p className="text-[11px] text-green-700">استيقظ</p>
        </div>
        <div className="card p-2.5 text-center bg-red-50 border-red-100">
          <p className="text-lg font-bold text-red-700 num-ltr">{asleepCount}</p>
          <p className="text-[11px] text-red-700">لم يستيقظ</p>
        </div>
        <div className="card p-2.5 text-center bg-amber-50 border-amber-100">
          <p className="text-lg font-bold text-amber-700 num-ltr">{phoneOffCount}</p>
          <p className="text-[11px] text-amber-700">مغلق</p>
        </div>
        <div className="card p-2.5 text-center bg-gray-50 border-gray-200">
          <p className="text-lg font-bold text-gray-700 num-ltr">{pendingCount}</p>
          <p className="text-[11px] text-gray-500">متبقي</p>
        </div>
      </div>

      {/* قائمة الأعضاء */}
      {membersLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-24 bg-gray-100" />)}
        </div>
      ) : members.length === 0 ? (
        <div className="card text-center py-12 text-gray-400">
          <p className="text-base font-medium mb-1">لا يوجد أعضاء مسندون إليك حاليًا</p>
          <p className="text-xs">تقوم إدارة المبادرة بإضافة الأعضاء وتعيينهم لمجموعتك</p>
        </div>
      ) : (
        <div className="space-y-3">
          {members.map((member) => {
            const currentStatus = statusMap.get(member.id)
            return (
              <div key={member.id} className="card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-800 truncate">{member.full_name}</p>
                    {member.notes && <p className="text-xs text-gray-400 truncate">{member.notes}</p>}
                  </div>
                  {member.phone && (
                    <a
                      href={`tel:${member.phone}`}
                      className="btn-secondary btn-sm shrink-0 text-primary-700"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="num-ltr">{member.phone}</span>
                    </a>
                  )}
                </div>

                <WakeStatusButtons
                  value={currentStatus}
                  onChange={(status) => setWakeStatus.mutate({ memberId: member.id, status })}
                />
              </div>
            )
          })}
        </div>
      )}

      {/* رفع التقرير اليومي للإدارة */}
      {members.length > 0 && (
        <div className="card space-y-3 border-primary-200 bg-primary-50/30">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-gray-800">التقرير اليومي للإدارة</h3>
            {existingReport && (
              <span className="badge badge-green inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                تم الرفع
              </span>
            )}
          </div>
          <textarea
            value={reportNotes}
            onChange={(e) => setReportNotes(e.target.value)}
            rows={2}
            placeholder="ملاحظات التقرير اليومي (اختياري)..."
            className="input resize-none"
          />
          <button
            onClick={() => submitDailyReport.mutate()}
            disabled={submitDailyReport.isPending}
            className="btn-primary w-full"
          >
            {submitDailyReport.isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> <span>جاري الرفع...</span></>
            ) : (
              <><Send className="w-4 h-4" /> <span>{existingReport ? 'تحديث التقرير اليومي' : 'رفع التقرير اليومي ✅'}</span></>
            )}
          </button>
        </div>
      )}
    </div>
  )
}
