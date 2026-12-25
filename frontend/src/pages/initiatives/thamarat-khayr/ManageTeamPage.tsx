import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, UserPlus, Trash2, ArrowUpDown, Loader2 } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { addMemberManuallyToInitiative } from '@/hooks/useInitiatives'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import { cn } from '@/lib/utils'
import { INITIATIVE_ROLE_LABELS, type InitiativeRole } from '@/types'
import toast from 'react-hot-toast'

export default function ManageTeamPage() {
  const navigate = useNavigate()
  const { initiative, isDirector } = useThamaratContext()
  const queryClient = useQueryClient()

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [newSupRole, setNewSupRole] = useState<'supervisor' | 'general_supervisor'>('supervisor')

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['thamarat-initiative-members', initiative?.id],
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

  const addSupervisor = useMutation({
    mutationFn: async () => {
      if (!initiative) throw new Error('المبادرة غير موجودة')
      return addMemberManuallyToInitiative({
        initiativeId: initiative.id,
        fullName,
        phone,
        initRole: newSupRole,
      })
    },
    onSuccess: (res) => {
      toast.success(
        res.alreadyExisted
          ? `المستخدم مسجل مسبقًا (${res.fullName}) — تمت إضافته لمبادرة ثمرة خير ✅`
          : `تم إنشاء حساب ${res.fullName} وإضافته لمبادرة ثمرة خير ✅`
      )
      queryClient.invalidateQueries({ queryKey: ['thamarat-initiative-members'] })
      queryClient.invalidateQueries({ queryKey: ['supervisors-view'] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      setFullName('')
      setPhone('')
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الإضافة'),
  })

  const toggleRole = useMutation({
    mutationFn: async ({ memberId, nextRole }: { memberId: string; nextRole: 'supervisor' | 'general_supervisor' }) => {
      const { error } = await supabase
        .from('initiative_members')
        .update({ role: nextRole })
        .eq('id', memberId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم تحديث درجة المشرف ✅')
      queryClient.invalidateQueries({ queryKey: ['thamarat-initiative-members'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر التحديث'),
  })

  const removeMember = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from('initiative_members').delete().eq('id', memberId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تمت إزالة المشرف من المبادرة')
      queryClient.invalidateQueries({ queryKey: ['thamarat-initiative-members'] })
      queryClient.invalidateQueries({ queryKey: ['supervisors-view'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الحذف'),
  })

  const managementMembers = members.filter((m) => m.role === 'director' || m.role === 'deputy')
  const supervisorMembers = members.filter((m) => m.role === 'supervisor' || m.role === 'general_supervisor')

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-gray-800">إدارة فريق مبادرة ثمرة خير</h2>
          <p className="text-xs text-gray-500">إضافة ومتابعة مشرفي المبادرة</p>
        </div>
      </div>

      {/* قيادة المبادرة */}
      {managementMembers.length > 0 && (
        <div className="card space-y-2">
          <h3 className="font-bold text-sm text-gray-700">إدارة المبادرة</h3>
          {managementMembers.map((m) => (
            <div key={m.id} className="bg-gray-50 rounded-xl p-3 flex items-center justify-between text-sm">
              <div>
                <p className="font-medium text-gray-800">{m.profiles?.full_name}</p>
                {m.profiles?.phone && <p className="text-xs text-gray-500 num-ltr">{m.profiles.phone}</p>}
              </div>
              <span className="badge badge-blue">{INITIATIVE_ROLE_LABELS[m.role]}</span>
            </div>
          ))}
        </div>
      )}

      {/* إضافة مشرف جديد يدويًا (بدون اختيار من مبادرة أخرى) */}
      {isDirector && (
        <div className="card space-y-3 border-primary-100">
          <h3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary-600" />
            <span>إضافة مشرف جديد لمبادرة ثمرة خير</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="اسم المشرف الكامل *"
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
              value={newSupRole}
              onChange={(e) => setNewSupRole(e.target.value as 'supervisor' | 'general_supervisor')}
              className="input"
            >
              <option value="supervisor">مشرف عادي</option>
              <option value="general_supervisor">مشرف عام</option>
            </select>
          </div>
          <p className="text-xs text-gray-500">
            كلمة المرور الافتراضية لأي مستخدم جديد هي رقم جواله، وإذا كان مسجلًا مسبقًا فستُضاف له هذه المبادرة تلقائيًا.
          </p>
          <button
            onClick={() => addSupervisor.mutate()}
            disabled={!fullName.trim() || !phone.trim() || addSupervisor.isPending}
            className="btn-primary btn-sm"
          >
            {addSupervisor.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'إضافة المشرف'}
          </button>
        </div>
      )}

      {/* قائمة المشرفين */}
      <div className="card space-y-3">
        <h3 className="font-bold text-sm text-gray-800">المشرفون ({supervisorMembers.length})</h3>
        {isLoading ? (
          <div className="h-20 animate-pulse bg-gray-100 rounded-xl" />
        ) : supervisorMembers.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-4">لا يوجد مشرفون مضافون في ثمرة خير بعد</p>
        ) : (
          <div className="space-y-2">
            {supervisorMembers.map((m) => (
              <div key={m.id} className="bg-gray-50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-sm text-gray-800">{m.profiles?.full_name}</p>
                  {m.profiles?.phone && <p className="text-xs text-gray-500 num-ltr">{m.profiles.phone}</p>}
                  <span className={cn('badge text-[10px] mt-1', m.role === 'general_supervisor' ? 'badge-yellow' : 'badge-gray')}>
                    {INITIATIVE_ROLE_LABELS[m.role]}
                  </span>
                </div>
                {isDirector && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        toggleRole.mutate({
                          memberId: m.id,
                          nextRole: m.role === 'general_supervisor' ? 'supervisor' : 'general_supervisor',
                        })
                      }
                      className="btn-secondary btn-sm text-xs"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      <span>{m.role === 'general_supervisor' ? 'إرجاع لمشرف عادي' : 'ترقية لمشرف عام'}</span>
                    </button>
                    <button
                      onClick={() => removeMember.mutate(m.id)}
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
    </div>
  )
}
