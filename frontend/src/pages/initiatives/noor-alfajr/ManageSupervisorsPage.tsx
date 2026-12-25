import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, UserPlus, Trash2, ArrowUpDown, FileText, Loader2 } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { addMemberManuallyToInitiative } from '@/hooks/useInitiatives'
import { useNoorContext } from '@/hooks/useNoorAlFajr'
import { cn, formatDate } from '@/lib/utils'
import type { InitiativeRole, FajrSupervisorAssignment, FajrGeneralSupervisorReport } from '@/types'
import toast from 'react-hot-toast'

const ROLE_LABELS: Record<InitiativeRole, string> = {
  director: 'مدير المبادرة',
  deputy: 'نائب المدير',
  general_supervisor: 'مشرف عام (مؤقت)',
  supervisor: 'مشرف عادي',
}

export default function ManageSupervisorsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative, isDirector, isManagement } = useNoorContext()
  const queryClient = useQueryClient()

  // إدخال يدوي لبيانات المشرف الجديد (بدون قائمة منسدلة لمستخدمي المبادرات الأخرى)
  const [newSupName, setNewSupName] = useState('')
  const [newSupPhone, setNewSupPhone] = useState('')
  const [newSupRole, setNewSupRole] = useState<'supervisor' | 'general_supervisor'>('supervisor')
  const [assignGenSupId, setAssignGenSupId] = useState('')
  const [assignSupId, setAssignSupId] = useState('')

  const { data: members = [] } = useQuery({
    queryKey: ['noor-initiative-members', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('id, user_id, role, is_active, profiles!initiative_members_user_id_fkey(full_name, phone)')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)
      return (data ?? []) as unknown as {
        id: string
        user_id: string
        role: InitiativeRole
        profiles: { full_name: string; phone: string | null } | null
      }[]
    },
    enabled: !!initiative,
  })

  const { data: assignments = [] } = useQuery({
    queryKey: ['fajr-assignments', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('fajr_supervisor_assignments')
        .select('*')
        .eq('initiative_id', initiative.id)
      return (data ?? []) as FajrSupervisorAssignment[]
    },
    enabled: !!initiative,
  })

  const { data: genReports = [] } = useQuery({
    queryKey: ['fajr-gen-reports', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('fajr_general_supervisor_reports')
        .select('*')
        .eq('initiative_id', initiative.id)
        .order('created_at', { ascending: false })
        .limit(20)
      return (data ?? []) as FajrGeneralSupervisorReport[]
    },
    enabled: !!initiative && isManagement,
  })

  // أسماء أعضاء مبادرة نور الفجر فقط
  const userNameMap = new Map(members.map((m) => [m.user_id, m.profiles?.full_name ?? 'مشرف']))

  // إضافة مشرف للمبادرة يدويًا (مدير المبادرة أو المدير العام فقط)
  const addSupervisor = useMutation({
    mutationFn: async () => {
      if (!initiative) throw new Error('المبادرة غير موجودة')
      return addMemberManuallyToInitiative({
        initiativeId: initiative.id,
        fullName: newSupName,
        phone: newSupPhone,
        initRole: newSupRole,
      })
    },
    onSuccess: (res) => {
      toast.success(
        res.alreadyExisted
          ? `المستخدم مسجل مسبقًا (${res.fullName}) — تمت إضافته لمبادرة نور الفجر ✅`
          : `تم إنشاء حساب ${res.fullName} وإضافته لمبادرة نور الفجر ✅`
      )
      queryClient.invalidateQueries({ queryKey: ['noor-initiative-members'] })
      queryClient.invalidateQueries({ queryKey: ['noor-supervisors-dropdown'] })
      queryClient.invalidateQueries({ queryKey: ['noor-staff-wake-list'] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      setNewSupName('')
      setNewSupPhone('')
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الإضافة'),
  })

  const toggleGeneralSupervisor = useMutation({
    mutationFn: async ({ memberId, nextRole }: { memberId: string; nextRole: 'supervisor' | 'general_supervisor' }) => {
      const { error } = await supabase
        .from('initiative_members')
        .update({ role: nextRole })
        .eq('id', memberId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم تحديث درجة المشرف ✅')
      queryClient.invalidateQueries({ queryKey: ['noor-initiative-members'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر التحديث'),
  })

  const removeSupervisor = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from('initiative_members').delete().eq('id', memberId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تمت إزالة المشرف')
      queryClient.invalidateQueries({ queryKey: ['noor-initiative-members'] })
      queryClient.invalidateQueries({ queryKey: ['noor-supervisors-dropdown'] })
      queryClient.invalidateQueries({ queryKey: ['noor-staff-wake-list'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الحذف'),
  })

  const assignToGeneral = useMutation({
    mutationFn: async () => {
      if (!initiative || !user || !assignGenSupId || !assignSupId) return
      const { error } = await supabase.from('fajr_supervisor_assignments').upsert(
        {
          initiative_id: initiative.id,
          general_supervisor_id: assignGenSupId,
          supervisor_id: assignSupId,
          assigned_by: user.id,
          status: 'pending',
        },
        { onConflict: 'initiative_id,supervisor_id' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم إرسال التكليف للمشرف العام (بانتظار قبوله/رفضه)')
      queryClient.invalidateQueries({ queryKey: ['fajr-assignments'] })
      setAssignSupId('')
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر التكليف'),
  })

  const generalSupervisors = members.filter((m) => m.role === 'general_supervisor')
  const regularSupervisors = members.filter((m) => m.role === 'supervisor')
  const deputyMembers = members.filter((m) => m.role === 'deputy')

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-gray-800">إدارة المشرفين والتكليفات</h2>
          <p className="text-xs text-gray-500">مبادرة نور الفجر</p>
        </div>
      </div>

      {/* النائب (عرض للمتابعة فقط دون تعديل أو حذف) */}
      {deputyMembers.length > 0 && (
        <div className="card space-y-2">
          <h3 className="font-bold text-sm text-gray-700">نائب مدير المبادرة (معيّن من المدير العام)</h3>
          {deputyMembers.map((d) => (
            <div key={d.id} className="bg-gray-50 rounded-xl p-3 flex items-center justify-between text-sm">
              <span className="font-medium text-gray-800">{d.profiles?.full_name}</span>
              <span className="badge badge-blue">نائب المدير</span>
            </div>
          ))}
        </div>
      )}

      {/* إضافة مشرف جديد يدويًا (للمدير فقط) */}
      {isDirector && (
        <div className="card space-y-3 border-primary-100">
          <h3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary-600" />
            <span>إضافة مشرف جديد لمبادرة نور الفجر</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="اسم المشرف الكامل *"
              value={newSupName}
              onChange={(e) => setNewSupName(e.target.value)}
              className="input"
            />
            <input
              type="tel"
              inputMode="tel"
              placeholder="رقم الجوال *"
              value={newSupPhone}
              onChange={(e) => setNewSupPhone(e.target.value)}
              className="input num-ltr text-left"
              dir="ltr"
            />
            <select
              value={newSupRole}
              onChange={(e) => setNewSupRole(e.target.value as 'supervisor' | 'general_supervisor')}
              className="input"
            >
              <option value="supervisor">مشرف عادي</option>
              <option value="general_supervisor">مشرف عام (مؤقت)</option>
            </select>
          </div>
          <p className="text-xs text-gray-500">
            كلمة المرور المبدئية لأي مستخدم جديد هي رقم جواله، وإذا كان مسجلًا مسبقًا فستُضاف له مبادرة نور الفجر تلقائيًا.
          </p>
          <button
            onClick={() => addSupervisor.mutate()}
            disabled={!newSupName.trim() || !newSupPhone.trim() || addSupervisor.isPending}
            className="btn-primary btn-sm"
          >
            {addSupervisor.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'إضافة المشرف'}
          </button>
        </div>
      )}

      {/* قائمة المشرفين */}
      <div className="card space-y-3">
        <h3 className="font-bold text-sm text-gray-800">المشرفون والمشرفون العموم</h3>
        {members.filter((m) => m.role === 'supervisor' || m.role === 'general_supervisor').length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-4">لا يوجد مشرفون مضافون في نور الفجر بعد</p>
        ) : (
          <div className="space-y-2">
            {members
              .filter((m) => m.role === 'supervisor' || m.role === 'general_supervisor')
              .map((m) => (
                <div key={m.id} className="bg-gray-50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-gray-800">{m.profiles?.full_name}</p>
                    {m.profiles?.phone && <p className="text-xs text-gray-500 num-ltr">{m.profiles.phone}</p>}
                    <span className={cn('badge text-[10px] mt-1', m.role === 'general_supervisor' ? 'badge-yellow' : 'badge-gray')}>
                      {ROLE_LABELS[m.role]}
                    </span>
                  </div>
                  {isDirector && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          toggleGeneralSupervisor.mutate({
                            memberId: m.id,
                            nextRole: m.role === 'general_supervisor' ? 'supervisor' : 'general_supervisor',
                          })
                        }
                        className="btn-secondary btn-sm text-xs"
                        title="تغيير الدرجة"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <span>{m.role === 'general_supervisor' ? 'إرجاع لمشرف عادي' : 'تكليف مشرف عام'}</span>
                      </button>
                      <button
                        onClick={() => removeSupervisor.mutate(m.id)}
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                        title="إزالة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* إسناد مشرفين تحت المشرف العام (للإدارة: المدير والنائب) */}
      {isManagement && generalSupervisors.length > 0 && regularSupervisors.length > 0 && (
        <div className="card space-y-3">
          <h3 className="font-bold text-sm text-gray-800">توزيع المشرفين تحت المشرف العام</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={assignGenSupId}
              onChange={(e) => setAssignGenSupId(e.target.value)}
              className="input flex-1"
            >
              <option value="">اختر المشرف العام...</option>
              {generalSupervisors.map((g) => (
                <option key={g.user_id} value={g.user_id}>{g.profiles?.full_name}</option>
              ))}
            </select>
            <select
              value={assignSupId}
              onChange={(e) => setAssignSupId(e.target.value)}
              className="input flex-1"
            >
              <option value="">اختر المشرف...</option>
              {regularSupervisors.map((s) => (
                <option key={s.user_id} value={s.user_id}>{s.profiles?.full_name}</option>
              ))}
            </select>
            <button
              onClick={() => assignToGeneral.mutate()}
              disabled={!assignGenSupId || !assignSupId || assignToGeneral.isPending}
              className="btn-primary btn-sm shrink-0"
            >
              إسناد
            </button>
          </div>

          {assignments.length > 0 && (
            <div className="space-y-1.5 pt-2">
              {assignments.map((a) => (
                <div key={a.id} className="bg-gray-50 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <span>
                    <strong className="text-gray-800">{userNameMap.get(a.supervisor_id) ?? 'مشرف'}</strong>
                    {' ← تحت '}
                    <strong className="text-primary-700">{userNameMap.get(a.general_supervisor_id) ?? 'مشرف عام'}</strong>
                  </span>
                  <span className={cn('badge text-[10px]', {
                    'badge-yellow': a.status === 'pending',
                    'badge-green': a.status === 'accepted',
                    'badge-red': a.status === 'rejected',
                  })}>
                    {a.status === 'pending' ? 'بانتظار الموافقة' : a.status === 'accepted' ? 'مقبول' : 'مرفوض'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* تقارير المشرفين العموم */}
      {isManagement && genReports.length > 0 && (
        <div className="card space-y-3">
          <h3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary-600" />
            <span>تقارير المشرفين العموم</span>
          </h3>
          <div className="space-y-2">
            {genReports.map((r) => (
              <div key={r.id} className="bg-gray-50 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-800">{userNameMap.get(r.general_supervisor_id) ?? 'مشرف عام'}</span>
                  <span className="text-gray-400">{formatDate(r.report_date)}</span>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">{r.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
