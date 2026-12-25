import { useNavigate } from 'react-router-dom'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ChevronRight, Plus, X, Loader2, Phone } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn, toLatinNumerals } from '@/lib/utils'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import toast from 'react-hot-toast'

const schema = z.object({
  full_name: z.string().min(3, 'الاسم يجب أن يكون 3 أحرف على الأقل'),
  supervisor_id: z.string().optional(),
  phones: z.array(z.object({ value: z.string().min(7, 'رقم الجوال غير صحيح') }))
    .min(1, 'يجب إضافة رقم جوال واحد على الأقل'),
})

type FormData = z.infer<typeof schema>

export default function AddContributorPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative, isManagement } = useThamaratContext()
  const queryClient = useQueryClient()

  const canAssignSupervisor = isManagement

  // جلب مشرفي مبادرة ثمرة خير فقط
  const { data: supervisors = [] } = useQuery({
    queryKey: ['thamarat-supervisors-select', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('user_id, profiles!initiative_members_user_id_fkey(id, full_name)')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)

      return (data ?? [])
        .map((m) => m.profiles as unknown as { id: string; full_name: string } | null)
        .filter((p): p is { id: string; full_name: string } => Boolean(p))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
    },
    enabled: canAssignSupervisor && !!initiative,
  })

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      supervisor_id: user?.id ?? '',
      phones: [{ value: '' }],
    },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'phones' })

  const addContributor = useMutation({
    mutationFn: async (data: FormData) => {
      if (!initiative) throw new Error('المبادرة غير موجودة')
      const { error } = await supabase.from('contributors').insert({
        initiative_id: initiative.id,
        supervisor_id: (canAssignSupervisor && data.supervisor_id) ? data.supervisor_id : user!.id,
        full_name: data.full_name.trim(),
        phones: data.phones.map((p) => toLatinNumerals(p.value).trim()),
        is_active: true,
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-contributors'] })
      queryClient.invalidateQueries({ queryKey: ['contributors-list'] })
      queryClient.invalidateQueries({ queryKey: ['thamarat-stats'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      toast.success('تم إضافة المساهم بنجاح ✅')
      navigate(-1)
    },
    onError: (err: Error) => toast.error(err.message || 'حدث خطأ أثناء إضافة المساهم'),
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800">إضافة مساهم جديد</h2>
      </div>

      <form onSubmit={handleSubmit((d) => addContributor.mutate(d))} className="space-y-4">
        <div className="card space-y-4">
          <div>
            <label className="label">الاسم كما في البطاقة *</label>
            <input
              type="text"
              placeholder="الاسم الرباعي"
              {...register('full_name')}
              className={cn('input', errors.full_name && 'input-error')}
            />
            {errors.full_name && <p className="text-red-500 text-xs mt-1">{errors.full_name.message}</p>}
          </div>

          {canAssignSupervisor && supervisors.length > 0 && (
            <div>
              <label className="label">المشرف المسؤول</label>
              <select {...register('supervisor_id')} className="input">
                <option value={user?.id}>أنا ({supervisors.find((s) => s.id === user?.id)?.full_name ?? 'الحالي'})</option>
                {supervisors
                  .filter((s) => s.id !== user?.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name}</option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="label">أرقام الجوال (يفضل رقم المحفظة) *</label>
            <div className="space-y-2">
              {fields.map((field, index) => (
                <div key={field.id}>
                  <div className="flex gap-2">
                    <div className="flex-1 relative">
                      <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="tel"
                        inputMode="tel"
                        placeholder="7xxxxxxxx"
                        {...register(`phones.${index}.value`)}
                        className={cn(
                          'input pr-9 num-ltr text-left',
                          errors.phones?.[index]?.value && 'input-error'
                        )}
                        dir="ltr"
                      />
                    </div>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="p-2.5 rounded-xl bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {errors.phones?.[index]?.value && (
                    <p className="text-red-500 text-xs mt-1">{errors.phones[index]?.value?.message}</p>
                  )}
                </div>
              ))}
              {errors.phones?.root && (
                <p className="text-red-500 text-xs">{errors.phones.root.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => append({ value: '' })}
              className="mt-2 btn btn-secondary btn-sm w-full"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة رقم آخر</span>
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || !initiative}
          className="btn-primary w-full btn-lg"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>جاري الحفظ...</span>
            </>
          ) : (
            'إضافة المساهم ✅'
          )}
        </button>
      </form>
    </div>
  )
}
