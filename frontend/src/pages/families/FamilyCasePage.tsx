import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ChevronRight, CheckCircle, XCircle, UserCheck, Loader2,
  Phone, MapPin, Users, Home, Briefcase, FileText
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { cn, formatDate } from '@/lib/utils'
import type { Family, FamilyCase, FamilyStatus, Profile } from '@/types'
import toast from 'react-hot-toast'

const NEED_LABELS: Record<string, string> = {
  disease: '🏥 مرض', rent: '🏠 إيجار', debt: '💳 دين', food_basket: '🧺 سلة غذائية',
}

export default function FamilyCasePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, role } = useAuth()
  const queryClient = useQueryClient()
  const isSuperAdmin = role === 'super_admin'
  const [assigneeId, setAssigneeId] = useState('')
  const [fieldNotes, setFieldNotes] = useState('')
  const [selectedInitiatives, setSelectedInitiatives] = useState<string[]>([])

  const { data: family, isLoading } = useQuery({
    queryKey: ['family', id],
    queryFn: async () => {
      const { data } = await supabase
        .from('families')
        .select(`*, profiles!families_submitted_by_fkey(full_name), family_cases(*, profiles!family_cases_assigned_to_fkey(full_name))`)
        .eq('id', id!)
        .single()
      return data as Family & { profiles: Profile; family_cases: (FamilyCase & { profiles: Profile })[] }
    },
    enabled: !!id,
  })

  const { data: users = [] } = useQuery({
    queryKey: ['all-users'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, role').eq('is_active', true).order('full_name')
      return data as Profile[]
    },
    enabled: isSuperAdmin,
  })

  const { data: initiatives = [] } = useQuery({
    queryKey: ['initiatives'],
    queryFn: async () => {
      const { data } = await supabase.from('initiatives').select('id, name_ar').eq('is_active', true)
      return data as { id: string; name_ar: string }[]
    },
    enabled: isSuperAdmin,
  })

  // تكليف شخص بالتحقق
  const assignCase = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('family_cases').insert({
        family_id: id,
        assigned_to: assigneeId,
        assigned_by: user!.id,
        status: 'pending',
      })
      if (error) throw error
      // تحديث حالة الأسرة
      await supabase.from('families').update({ status: 'verified' }).eq('id', id!)
      // إرسال إشعار
      await supabase.from('notifications').insert({
        user_id: assigneeId,
        type: 'case_assigned',
        title: 'تكليف بمهمة تحقق',
        message: `تم تكليفك بالتحقق من حالة الأسرة: ${family?.head_name}`,
        data: { family_id: id },
        related_entity_type: 'family',
        related_entity_id: id,
      })
    },
    onSuccess: () => {
      toast.success('تم تعيين المحقق وإرسال الإشعار')
      queryClient.invalidateQueries({ queryKey: ['family', id] })
      setAssigneeId('')
    },
    onError: () => toast.error('حدث خطأ'),
  })

  // رد المُكلَّف بالتحقق
  const submitFieldNotes = useMutation({
    mutationFn: async (caseId: string) => {
      const { error } = await supabase
        .from('family_cases')
        .update({ field_notes: fieldNotes, status: 'done' })
        .eq('id', caseId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم رفع ملاحظاتك')
      queryClient.invalidateQueries({ queryKey: ['family', id] })
    },
    onError: () => toast.error('حدث خطأ'),
  })

  // اعتماد / رفض الحالة
  const updateStatus = useMutation({
    mutationFn: async (status: FamilyStatus) => {
      await supabase.from('families').update({ status }).eq('id', id!)
      if (status === 'approved' && selectedInitiatives.length > 0) {
        await supabase.from('family_initiative_access').insert(
          selectedInitiatives.map((initId) => ({
            family_id: id,
            initiative_id: initId,
            visible_fields: ['head_name', 'phones', 'governorate', 'city'],
            granted_by: user!.id,
          }))
        )
      }
    },
    onSuccess: (_, status) => {
      toast.success(status === 'approved' ? 'تم اعتماد الحالة ✅' : 'تم رفض الحالة')
      queryClient.invalidateQueries({ queryKey: ['family', id] })
      queryClient.invalidateQueries({ queryKey: ['families'] })
    },
    onError: () => toast.error('حدث خطأ'),
  })

  // هل الشخص الحالي مكلَّف بتحقق؟
  const myAssignment = family?.family_cases?.find(
    (c: FamilyCase) => c.assigned_to === user?.id && c.status !== 'done'
  )

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    )
  }

  if (!family) return <div className="text-center py-16 text-gray-400">الحالة غير موجودة</div>

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800">تفاصيل الحالة</h2>
      </div>

      {/* البيانات الشخصية (للمدير العام فقط بشكل كامل) */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-bold text-gray-700 text-sm">👤 البيانات الشخصية</h3>
          <span className={cn('badge', {
            'badge-yellow': family.status === 'pending',
            'badge-blue': family.status === 'verified',
            'badge-green': family.status === 'approved',
            'badge-red': family.status === 'rejected',
          })}>
            {family.status === 'pending' ? 'معلقة' :
             family.status === 'verified' ? 'قيد التحقق' :
             family.status === 'approved' ? 'معتمدة' : 'مرفوضة'}
          </span>
        </div>

        {isSuperAdmin || myAssignment ? (
          <>
            <InfoRow icon={<Users />} label="الاسم" value={family.head_name} />
            <InfoRow icon={<Users />} label="الحالة الاجتماعية" value={family.marital_status} />
            <InfoRow icon={<Users />} label="عدد الأفراد" value={`${family.family_size} أفراد`} />
            <InfoRow icon={<Home />} label="السكن" value={family.house_ownership === 'owned' ? 'ملك' : 'إيجار'} />
            {(family.phones ?? []).map((p: string, i: number) => (
              <InfoRow key={i} icon={<Phone />} label={`جوال ${i + 1}`} value={p} dir="ltr" />
            ))}
            <InfoRow icon={<MapPin />} label="المحافظة" value={`${family.governorate} · ${family.city}`} />
            <InfoRow icon={<MapPin />} label="العنوان" value={family.address} />
            <InfoRow icon={<FileText />} label="الهوية" value={`${family.id_type} · ${family.id_number}`} dir="ltr" />
            {family.occupation && <InfoRow icon={<Briefcase />} label="العمل" value={family.occupation} />}
            {family.skills && <InfoRow icon={<Briefcase />} label="المهارات" value={family.skills} />}
            <div>
              <p className="text-xs text-gray-500 mb-1.5">نوع الحاجة:</p>
              <div className="flex flex-wrap gap-1">
                {(family.need_types ?? []).map((n: string) => (
                  <span key={n} className="badge badge-blue">{NEED_LABELS[n] ?? n}</span>
                ))}
              </div>
            </div>
            {family.notes && <InfoRow icon={<FileText />} label="ملاحظات" value={family.notes} />}
            <p className="text-xs text-gray-400">
              رُفعت بتاريخ {formatDate(family.created_at)} بواسطة {(family.profiles as Profile)?.full_name}
            </p>
          </>
        ) : (
          <div className="text-center py-4 text-gray-400">
            <p className="text-sm">عرض البيانات الكاملة متاح للمدير العام فقط</p>
          </div>
        )}
      </div>

      {/* مهمة التحقق الخاصة بالشخص الحالي */}
      {myAssignment && (
        <div className="card border-orange-200 bg-orange-50 space-y-3">
          <h3 className="font-bold text-orange-800 text-sm">📋 مهمة التحقق المكلَّف بها</h3>
          <p className="text-xs text-orange-700">
            كُلِّفت بالنزول والتحقق من هذه الحالة. بعد الانتهاء أدخل ملاحظاتك:
          </p>
          <textarea
            value={fieldNotes}
            onChange={(e) => setFieldNotes(e.target.value)}
            rows={4}
            placeholder="ملاحظات ما بعد النزول الميداني..."
            className="input resize-none"
          />
          <button
            onClick={() => submitFieldNotes.mutate(myAssignment.id)}
            disabled={!fieldNotes.trim() || submitFieldNotes.isPending}
            className="btn-primary w-full"
          >
            {submitFieldNotes.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'رفع الملاحظات ✅'}
          </button>
        </div>
      )}

      {/* تقارير التحقق السابقة */}
      {isSuperAdmin && family.family_cases && family.family_cases.length > 0 && (
        <div className="card space-y-3">
          <h3 className="font-bold text-gray-700 text-sm">📋 تقارير التحقق</h3>
          {family.family_cases.map((c: FamilyCase & { profiles: Profile }) => (
            <div key={c.id} className="bg-gray-50 rounded-xl p-3">
              <div className="flex justify-between mb-1">
                <span className="text-sm font-medium text-gray-700">{c.profiles?.full_name}</span>
                <span className={cn('badge text-xs', c.status === 'done' ? 'badge-green' : 'badge-yellow')}>
                  {c.status === 'done' ? 'مكتمل' : 'قيد التنفيذ'}
                </span>
              </div>
              {c.field_notes ? (
                <p className="text-xs text-gray-600">{c.field_notes}</p>
              ) : (
                <p className="text-xs text-gray-400">لم يتم رفع الملاحظات بعد</p>
              )}
              <p className="text-xs text-gray-400 mt-1">{formatDate(c.created_at)}</p>
            </div>
          ))}
        </div>
      )}

      {/* إجراءات المدير العام */}
      {isSuperAdmin && (
        <>
          {/* تكليف للتحقق */}
          {(family.status === 'pending' || family.status === 'verified') && (
            <div className="card space-y-3">
              <h3 className="font-bold text-gray-700 text-sm">👥 تكليف بالتحقق</h3>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="input"
              >
                <option value="">اختر الشخص المكلَّف...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
              <button
                onClick={() => assignCase.mutate()}
                disabled={!assigneeId || assignCase.isPending}
                className="btn-primary w-full"
              >
                {assignCase.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                  <><UserCheck className="w-4 h-4" /> تعيين المحقق</>
                )}
              </button>
            </div>
          )}

          {/* اعتماد أو رفض */}
          {family.status === 'verified' && (
            <div className="card space-y-3">
              <h3 className="font-bold text-gray-700 text-sm">⚖️ القرار النهائي</h3>

              <div>
                <p className="text-xs text-gray-500 mb-2">تحديد المبادرات المستحقة:</p>
                <div className="space-y-2">
                  {initiatives.map((init) => (
                    <label key={init.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedInitiatives.includes(init.id)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedInitiatives((p) => [...p, init.id])
                          else setSelectedInitiatives((p) => p.filter((x) => x !== init.id))
                        }}
                        className="w-4 h-4 text-primary-600 rounded"
                      />
                      <span className="text-sm text-gray-700">{init.name_ar}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => updateStatus.mutate('approved')}
                  disabled={updateStatus.isPending}
                  className="btn-primary flex-1"
                >
                  <CheckCircle className="w-4 h-4" /> اعتماد
                </button>
                <button
                  onClick={() => updateStatus.mutate('rejected')}
                  disabled={updateStatus.isPending}
                  className="btn-danger flex-1"
                >
                  <XCircle className="w-4 h-4" /> رفض
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function InfoRow({
  icon, label, value, dir,
}: { icon: React.ReactNode; label: string; value: string; dir?: 'ltr' | 'rtl' }) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-gray-400 w-4 h-4 shrink-0 mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0">
        <span className="text-xs text-gray-400">{label}: </span>
        <span className={cn('text-sm text-gray-700 font-medium', dir === 'ltr' && 'num-ltr')} dir={dir}>
          {value}
        </span>
      </div>
    </div>
  )
}
