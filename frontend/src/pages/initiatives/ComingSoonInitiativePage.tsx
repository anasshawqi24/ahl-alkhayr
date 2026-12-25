import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ChevronRight, Hammer, Loader2, Trash2, UserPlus } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { addMemberManuallyToInitiative, useInitiativeContext } from '@/hooks/useInitiatives'
import { INITIATIVE_ROLE_LABELS, type InitiativeRole } from '@/types'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

interface Props {
  initiativeName: string
}

export default function ComingSoonInitiativePage({ initiativeName }: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { initiative, hasAccess, isLoading, isDirector, isSuperAdmin } = useInitiativeContext(initiativeName)

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [supRole, setSupRole] = useState<'supervisor' | 'general_supervisor'>('supervisor')
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  const { data: members = [] } = useQuery({
    queryKey: ['reserved-init-members', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('id, user_id, role, profiles!initiative_members_user_id_fkey(full_name, phone)')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)
      return (data ?? []) as unknown as {
        id: string
        user_id: string
        role: InitiativeRole
        profiles: { full_name: string; phone: string | null } | null
      }[]
    },
    enabled: !!initiative && hasAccess,
  })

  const addSupervisor = useMutation({
    mutationFn: async () => {
      if (!initiative) throw new Error('المبادرة غير موجودة')
      return addMemberManuallyToInitiative({
        initiativeId: initiative.id,
        fullName,
        phone,
        initRole: supRole,
      })
    },
    onSuccess: (res) => {
      toast.success(
        res.alreadyExisted
          ? `المستخدم مسجل مسبقًا (${res.fullName}) — تمت إضافته للمبادرة ✅`
          : `تم تسجيل ${res.fullName} وإضافته للمبادرة ✅`
      )
      setFullName('')
      setPhone('')
      queryClient.invalidateQueries({ queryKey: ['reserved-init-members', initiative?.id] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الإضافة'),
  })

  const removeMember = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from('initiative_members').delete().eq('id', memberId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تمت إزالة العضو')
      setConfirmRemoveId(null)
      queryClient.invalidateQueries({ queryKey: ['reserved-init-members', initiative?.id] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الحذف'),
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    )
  }

  if (!hasAccess) {
    return <Navigate to="/unauthorized" replace />
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-gray-800">{initiative?.name_ar ?? 'المبادرة'}</h2>
          <p className="text-xs text-gray-500">
            {initiative?.type === 'seasonal' ? 'مبادرة موسمية' : 'مبادرة دائمة'}
          </p>
        </div>
      </div>

      <div className="card text-center py-10 space-y-3 border-amber-200 bg-amber-50/40">
        <div className="w-16 h-16 bg-amber-100 rounded-3xl flex items-center justify-center mx-auto">
          <Hammer className="w-8 h-8 text-amber-600" />
        </div>
        <h3 className="text-lg font-bold text-gray-800">مساحة المبادرة محجوزة</h3>
        <p className="text-sm text-gray-600 max-w-md mx-auto">
          هذه المساحة مخصصة لمبادرة <strong>{initiative?.name_ar}</strong> (
          {initiative?.type === 'seasonal' ? 'موسمية' : 'دائمة'}) وهي قيد البناء والتجهيز بالمواصفات المخصصة لها.
        </p>
      </div>

      {isDirector && (
        <div className="card space-y-3">
          <h3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary-600" />
            <span>إضافة مشرف جديد لمبادرة {initiative?.name_ar}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="الاسم الكامل *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="input"
            />
            <input
              type="tel"
              inputMode="tel"
              placeholder="رقم الجوال *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input num-ltr text-left"
              dir="ltr"
            />
            <select
              value={supRole}
              onChange={(e) => setSupRole(e.target.value as 'supervisor' | 'general_supervisor')}
              className="input"
            >
              <option value="supervisor">مشرف عادي</option>
              <option value="general_supervisor">مشرف عام</option>
            </select>
          </div>
          <p className="text-xs text-gray-500">
            كلمة المرور المبدئية لأي مستخدم جديد هي رقم جواله، وإذا كان مسجلًا مسبقًا فستُضاف له هذه المبادرة تلقائيًا.
          </p>
          <button
            onClick={() => addSupervisor.mutate()}
            disabled={!fullName.trim() || !phone.trim() || addSupervisor.isPending}
            className="btn-primary btn-sm"
          >
            {addSupervisor.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'إضافة للمبادرة'}
          </button>
        </div>
      )}

      {members.length > 0 && (
        <div className="card space-y-2">
          <h3 className="font-bold text-sm text-gray-800">فريق المبادرة ({members.length})</h3>
          {members.map((m) => (
            <div key={m.id} className="bg-gray-50 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-sm text-gray-800">{m.profiles?.full_name ?? 'عضو'}</p>
                <p className="text-xs text-gray-500 num-ltr">{m.profiles?.phone}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn('badge text-[10px]', m.role === 'director' ? 'badge-blue' : 'badge-gray')}>
                  {INITIATIVE_ROLE_LABELS[m.role]}
                </span>
                {(isSuperAdmin || (isDirector && (m.role === 'supervisor' || m.role === 'general_supervisor'))) && (
                  confirmRemoveId === m.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => removeMember.mutate(m.id)}
                        disabled={removeMember.isPending}
                        className="px-2 py-1 rounded-lg text-[11px] font-bold bg-red-600 text-white hover:bg-red-700"
                      >
                        تأكيد
                      </button>
                      <button
                        onClick={() => setConfirmRemoveId(null)}
                        className="px-2 py-1 rounded-lg text-[11px] text-gray-600 hover:bg-gray-200"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmRemoveId(m.id)}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                      title="إزالة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
