import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ChevronRight, Check, X, Send, Loader2, Users } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useNoorContext, getTodayDateString } from '@/hooks/useNoorAlFajr'
import type { FajrSupervisorAssignment, Profile } from '@/types'
import toast from 'react-hot-toast'

export default function GeneralSupervisorPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative } = useNoorContext()
  const queryClient = useQueryClient()
  const [summary, setSummary] = useState('')

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['my-gen-sup-assignments', user?.id, initiative?.id],
    queryFn: async () => {
      if (!user || !initiative) return []
      const { data } = await supabase
        .from('fajr_supervisor_assignments')
        .select('*')
        .eq('initiative_id', initiative.id)
        .eq('general_supervisor_id', user.id)
      return (data ?? []) as FajrSupervisorAssignment[]
    },
    enabled: !!user && !!initiative,
  })

  const { data: profiles = [] } = useQuery({
    queryKey: ['noor-profiles-names', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('profiles!initiative_members_user_id_fkey(id, full_name, phone)')
        .eq('initiative_id', initiative.id)
      return (data ?? [])
        .map((m) => m.profiles as unknown as Pick<Profile, 'id' | 'full_name' | 'phone'> | null)
        .filter((p): p is Pick<Profile, 'id' | 'full_name' | 'phone'> => Boolean(p))
    },
    enabled: !!initiative,
  })

  const profileMap = new Map(profiles.map((p) => [p.id, p]))

  const respondAssignment = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'accepted' | 'rejected' }) => {
      const { error } = await supabase
        .from('fajr_supervisor_assignments')
        .update({ status })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      toast.success(vars.status === 'accepted' ? 'تم قبول الإسناد ✅' : 'تم رفض الإسناد')
      queryClient.invalidateQueries({ queryKey: ['my-gen-sup-assignments'] })
      queryClient.invalidateQueries({ queryKey: ['noor-groups'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر تنفيذ الطلب'),
  })

  const submitReport = useMutation({
    mutationFn: async () => {
      if (!initiative || !user || !summary.trim()) return
      const { error } = await supabase.from('fajr_general_supervisor_reports').insert({
        initiative_id: initiative.id,
        general_supervisor_id: user.id,
        report_date: getTodayDateString(),
        summary: summary.trim(),
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم رفع تقريرك لإدارة المبادرة ✅')
      setSummary('')
      queryClient.invalidateQueries({ queryKey: ['fajr-gen-reports'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر رفع التقرير'),
  })

  const pending = assignments.filter((a) => a.status === 'pending')
  const accepted = assignments.filter((a) => a.status === 'accepted')

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-gray-800">لوحة المشرف العام</h2>
          <p className="text-xs text-gray-500">متابعة المشرفين ورفع التقارير للإدارة</p>
        </div>
      </div>

      {/* طلبات إسناد مشرفين بانتظار القبول أو الرفض */}
      {pending.length > 0 && (
        <div className="card border-amber-200 bg-amber-50 space-y-3">
          <h3 className="font-bold text-sm text-amber-900">طلبات تكليف بمتابعة مشرفين</h3>
          <div className="space-y-2">
            {pending.map((a) => {
              const sup = profileMap.get(a.supervisor_id)
              return (
                <div key={a.id} className="bg-white rounded-xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-gray-800">{sup?.full_name ?? 'مشرف'}</p>
                    {sup?.phone && <p className="text-xs text-gray-400 num-ltr">{sup.phone}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => respondAssignment.mutate({ id: a.id, status: 'accepted' })}
                      className="btn-primary btn-sm"
                    >
                      <Check className="w-3.5 h-3.5" /> قبول
                    </button>
                    <button
                      onClick={() => respondAssignment.mutate({ id: a.id, status: 'rejected' })}
                      className="btn-danger btn-sm"
                    >
                      <X className="w-3.5 h-3.5" /> رفض
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* المشرفون التابعون لي */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-gray-800">المشرفون تحت إشرافك ({accepted.length})</h3>
          {accepted.length > 0 && (
            <Link to="../groups" className="text-xs text-primary-700 font-medium hover:underline">
              عرض الإحصائيات والتفاصيل ←
            </Link>
          )}
        </div>
        {isLoading ? (
          <div className="h-16 animate-pulse bg-gray-100 rounded-xl" />
        ) : accepted.length === 0 ? (
          <div className="text-center py-6 text-gray-400 text-xs">
            <Users className="w-8 h-8 mx-auto mb-1 text-gray-300" />
            لا يوجد مشرفون تحت إشرافك حاليًا
          </div>
        ) : (
          <div className="space-y-2">
            {accepted.map((a) => {
              const sup = profileMap.get(a.supervisor_id)
              return (
                <div key={a.id} className="bg-gray-50 rounded-xl p-3 flex items-center justify-between">
                  <span className="font-medium text-sm text-gray-800">{sup?.full_name ?? 'مشرف'}</span>
                  <span className="badge badge-green">مقبول</span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* رفع تقرير للإدارة */}
      <div className="card space-y-3">
        <h3 className="font-bold text-sm text-gray-800">رفع تقرير عن أداء المشرفين للإدارة</h3>
        <textarea
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={3}
          placeholder="اكتب ملخص متابعة المشرفين وإنجازاتهم..."
          className="input resize-none"
        />
        <button
          onClick={() => submitReport.mutate()}
          disabled={!summary.trim() || submitReport.isPending}
          className="btn-primary w-full"
        >
          {submitReport.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : (
            <><Send className="w-4 h-4" /> <span>إرسال التقرير للإدارة</span></>
          )}
        </button>
      </div>
    </div>
  )
}
