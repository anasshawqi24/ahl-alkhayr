import { useState } from 'react'
import { useForm, useFieldArray, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Heart, X, Plus, Loader2, Phone } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { cn, toLatinNumerals } from '@/lib/utils'
import toast from 'react-hot-toast'

const schema = z.object({
  head_name: z.string().min(2, 'اسم رب الأسرة مطلوب'),
  marital_status: z.string().min(1, 'الحالة الاجتماعية مطلوبة'),
  family_size: z
    .number({ invalid_type_error: 'أدخل عدد أفراد الأسرة', required_error: 'عدد الأفراد مطلوب' })
    .int('يجب أن يكون عددًا صحيحًا')
    .positive('يجب أن يكون أكبر من صفر'),
  house_ownership: z.enum(['owned', 'rented'] as const),
  phones: z
    .array(z.object({ value: z.string().min(7, 'رقم التلفون يجب أن يكون 7 أرقام على الأقل') }))
    .min(1, 'رقم واحد على الأقل'),
  governorate: z.string().min(1, 'المحافظة مطلوبة'),
  city: z.string().min(1, 'المدينة مطلوبة'),
  address: z.string().min(1, 'العنوان التفصيلي مطلوب'),
  id_type: z.string().min(1, 'نوع الهوية مطلوب'),
  id_number: z.string().min(1, 'رقم الهوية مطلوب'),
  occupation: z.string().optional(),
  skills: z.string().optional(),
  need_types: z.array(z.string()).min(1, 'حدد نوع الحاجة على الأقل'),
  notes: z.string().optional(),
})

type FormData = z.infer<typeof schema>

const NEED_TYPES = [
  { value: 'disease', label: '🏥 مرض' },
  { value: 'rent', label: '🏠 إيجار' },
  { value: 'debt', label: '💳 دين' },
  { value: 'food_basket', label: '🧺 سلة غذائية' },
]

const MARITAL_STATUS = ['أعزب', 'متزوج', 'مطلق', 'أرمل', 'أرملة']

const GOVERNORATES = [
  'صنعاء', 'عدن', 'تعز', 'الحديدة', 'إب', 'ذمار', 'مأرب', 'حضرموت',
  'شبوة', 'البيضاء', 'المحويت', 'عمران', 'صعدة', 'الجوف', 'ريمة',
  'الضالع', 'لحج', 'أبين', 'المهرة', 'سقطرى', 'حجة',
]

interface Props {
  isOpen: boolean
  onClose: () => void
}

export default function SuggestFamilyModal({ isOpen, onClose }: Props) {
  const { user, profile } = useAuth()
  const queryClient = useQueryClient()
  const [step, setStep] = useState(1)

  const {
    register,
    control,
    handleSubmit,
    watch,
    trigger,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      house_ownership: 'rented',
      phones: [{ value: '' }],
      need_types: [],
    },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'phones' })
  const watchNeedTypes = watch('need_types')

  const submitCase = useMutation({
    mutationFn: async (data: FormData) => {
      if (!user) throw new Error('يرجى تسجيل الدخول أولاً')

      // التأكد من وجود سجل للمستخدم في profiles لتجنب خطأ المفتاح الأجنبي
      if (!profile) {
        await supabase.from('profiles').upsert({
          id: user.id,
          full_name: user.email?.split('@')[0] || 'مستخدم',
          phone: user.email?.split('@')[0] || null,
          role: 'supervisor',
          is_active: true,
        }, { onConflict: 'id' })
      }

      const cleanPhones = data.phones.map((p) => toLatinNumerals(p.value).trim())

      const { data: inserted, error } = await supabase
        .from('families')
        .insert({
          head_name: data.head_name.trim(),
          marital_status: data.marital_status,
          family_size: data.family_size,
          house_ownership: data.house_ownership,
          phones: cleanPhones,
          governorate: data.governorate,
          city: data.city.trim(),
          address: data.address.trim(),
          id_type: data.id_type,
          id_number: toLatinNumerals(data.id_number).trim(),
          occupation: data.occupation?.trim() || null,
          skills: data.skills?.trim() || null,
          need_types: data.need_types,
          notes: data.notes?.trim() || null,
          status: 'pending',
          submitted_by: user.id,
        })
        .select('id')
        .single()

      if (error) throw error

      // إرسال إشعار للمدير العام (أو جميع المدراء العامين)
      try {
        const { data: admins } = await supabase
          .from('profiles')
          .select('id')
          .eq('role', 'super_admin')
          .eq('is_active', true)

        if (admins && admins.length > 0 && inserted) {
          const senderName = profile?.full_name || user.email?.split('@')[0] || 'مستخدم'
          await supabase.from('notifications').insert(
            admins.map((admin) => ({
              user_id: admin.id,
              type: 'family_case_submitted',
              title: 'اقتراح أسرة محتاجة جديدة',
              message: `رفع ${senderName} حالة أسرة: ${data.head_name} (${data.governorate})`,
              data: { family_id: inserted.id },
              related_entity_type: 'family',
              related_entity_id: inserted.id,
            }))
          )
        }
      } catch (notifyErr) {
        console.warn('Notification error (non-blocking):', notifyErr)
      }
    },
    onSuccess: () => {
      toast.success('تم رفع الحالة بنجاح ✅ وستصل للمدير العام')
      queryClient.invalidateQueries({ queryKey: ['families'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      reset()
      setStep(1)
      onClose()
    },
    onError: (err: unknown) => {
      console.error('SuggestFamily error:', err)
      const message =
        (err as { message?: string })?.message || 'حدث خطأ أثناء رفع الحالة'
      toast.error(`تعذر الحفظ: ${message}`)
    },
  })

  const nextStep = async () => {
    let fieldsToValidate: (keyof FormData)[] = []
    if (step === 1) fieldsToValidate = ['head_name', 'marital_status', 'family_size', 'house_ownership', 'phones']
    if (step === 2) fieldsToValidate = ['governorate', 'city', 'address', 'id_type', 'id_number']

    const valid = await trigger(fieldsToValidate)
    if (valid) {
      setStep((s) => s + 1)
    } else {
      toast.error('يرجى إكمال الحقول المطلوبة بشكل صحيح')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-white rounded-3xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col">
        {/* رأس النافذة */}
        <div className="flex items-center gap-3 p-5 border-b border-gray-100 shrink-0">
          <div className="w-10 h-10 bg-red-50 rounded-2xl flex items-center justify-center">
            <Heart className="w-5 h-5 text-red-500 fill-red-500" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-gray-800">اقتراح أسرة محتاجة</h3>
            <p className="text-xs text-gray-500">خطوة {step} من 3</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* مؤشر الخطوات */}
        <div className="px-5 pt-4 shrink-0">
          <div className="flex gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={cn(
                  'flex-1 h-1.5 rounded-full transition-all duration-300',
                  s <= step ? 'bg-primary-600' : 'bg-gray-200'
                )}
              />
            ))}
          </div>
        </div>

        {/* المحتوى */}
        <form onSubmit={handleSubmit((d) => submitCase.mutate(d))} className="flex-1 overflow-y-auto">
          <div className="p-5 space-y-4">

            {/* الخطوة 1: البيانات الشخصية */}
            {step === 1 && (
              <>
                <h4 className="font-bold text-gray-700 text-sm">👤 البيانات الشخصية</h4>

                <div>
                  <label className="label">اسم رب الأسرة *</label>
                  <input {...register('head_name')} className={cn('input', errors.head_name && 'input-error')} placeholder="الاسم كما في الهوية" />
                  {errors.head_name && <p className="text-red-500 text-xs mt-1">{errors.head_name.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">الحالة الاجتماعية *</label>
                    <select {...register('marital_status')} className={cn('input', errors.marital_status && 'input-error')}>
                      <option value="">اختر...</option>
                      {MARITAL_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    {errors.marital_status && <p className="text-red-500 text-xs mt-1">{errors.marital_status.message}</p>}
                  </div>
                  <div>
                    <label className="label">عدد الأفراد *</label>
                    <input
                      type="number" inputMode="numeric"
                      {...register('family_size', { valueAsNumber: true })}
                      className={cn('input', errors.family_size && 'input-error')}
                      placeholder="مثال: 5"
                    />
                    {errors.family_size && <p className="text-red-500 text-xs mt-1">{errors.family_size.message}</p>}
                  </div>
                </div>

                <div>
                  <label className="label">البيت *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[{ v: 'owned', l: '🏠 ملك' }, { v: 'rented', l: '🔑 إيجار' }].map(({ v, l }) => (
                      <label key={v} className={cn(
                        'flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 cursor-pointer transition-all text-sm',
                        watch('house_ownership') === v ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'
                      )}>
                        <input type="radio" {...register('house_ownership')} value={v} className="sr-only" />
                        {l}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="label">أرقام التلفون *</label>
                  <div className="space-y-2">
                    {fields.map((field, i) => (
                      <div key={field.id}>
                        <div className="flex gap-2">
                          <div className="flex-1 relative">
                            <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                              type="tel" inputMode="tel"
                              {...register(`phones.${i}.value`)}
                              className={cn('input pr-9 num-ltr text-left', errors.phones?.[i]?.value && 'input-error')}
                              dir="ltr" placeholder="7xxxxxxxx"
                            />
                          </div>
                          {fields.length > 1 && (
                            <button type="button" onClick={() => remove(i)} className="p-2.5 rounded-xl bg-red-50 text-red-500">
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        {errors.phones?.[i]?.value && (
                          <p className="text-red-500 text-xs mt-1">{errors.phones[i]?.value?.message}</p>
                        )}
                      </div>
                    ))}
                    <button type="button" onClick={() => append({ value: '' })} className="btn btn-secondary btn-sm w-full">
                      <Plus className="w-4 h-4" /> إضافة رقم آخر
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* الخطوة 2: الموقع والهوية */}
            {step === 2 && (
              <>
                <h4 className="font-bold text-gray-700 text-sm">📍 الموقع والهوية</h4>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">المحافظة *</label>
                    <select {...register('governorate')} className={cn('input', errors.governorate && 'input-error')}>
                      <option value="">اختر...</option>
                      {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    {errors.governorate && <p className="text-red-500 text-xs mt-1">{errors.governorate.message}</p>}
                  </div>
                  <div>
                    <label className="label">المدينة *</label>
                    <input {...register('city')} className={cn('input', errors.city && 'input-error')} placeholder="المدينة / المنطقة" />
                    {errors.city && <p className="text-red-500 text-xs mt-1">{errors.city.message}</p>}
                  </div>
                </div>

                <div>
                  <label className="label">العنوان التفصيلي *</label>
                  <textarea {...register('address')} rows={2} className={cn('input resize-none', errors.address && 'input-error')} placeholder="الحي، الشارع، علامة مميزة..." />
                  {errors.address && <p className="text-red-500 text-xs mt-1">{errors.address.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">نوع الهوية *</label>
                    <select {...register('id_type')} className={cn('input', errors.id_type && 'input-error')}>
                      <option value="">اختر...</option>
                      <option value="national_id">بطاقة وطنية</option>
                      <option value="passport">جواز سفر</option>
                      <option value="military_id">هوية عسكرية</option>
                      <option value="other">أخرى</option>
                    </select>
                    {errors.id_type && <p className="text-red-500 text-xs mt-1">{errors.id_type.message}</p>}
                  </div>
                  <div>
                    <label className="label">رقم الهوية *</label>
                    <input {...register('id_number')} className={cn('input num-ltr text-left', errors.id_number && 'input-error')} dir="ltr" placeholder="رقم الهوية" />
                    {errors.id_number && <p className="text-red-500 text-xs mt-1">{errors.id_number.message}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">العمل <span className="text-gray-400">(اختياري)</span></label>
                    <input {...register('occupation')} className="input" placeholder="نوع العمل" />
                  </div>
                  <div>
                    <label className="label">المهارات <span className="text-gray-400">(اختياري)</span></label>
                    <input {...register('skills')} className="input" placeholder="مهارات خاصة" />
                  </div>
                </div>
              </>
            )}

            {/* الخطوة 3: نوع الحاجة والملاحظات */}
            {step === 3 && (
              <>
                <h4 className="font-bold text-gray-700 text-sm">🆘 نوع الحاجة</h4>

                <div>
                  <label className="label">نوع الحاجة * <span className="text-gray-400">(يمكن تحديد أكثر من نوع)</span></label>
                  <div className="grid grid-cols-2 gap-2">
                    {NEED_TYPES.map(({ value, label }) => (
                      <label key={value} className={cn(
                        'flex items-center gap-2 py-3 px-3 rounded-xl border-2 cursor-pointer transition-all text-sm',
                        watchNeedTypes?.includes(value)
                          ? 'border-primary-500 bg-primary-50 text-primary-700'
                          : 'border-gray-200 text-gray-600'
                      )}>
                        <Controller
                          name="need_types"
                          control={control}
                          render={({ field }) => (
                            <input
                              type="checkbox"
                              checked={field.value?.includes(value)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  field.onChange([...(field.value ?? []), value])
                                } else {
                                  field.onChange((field.value ?? []).filter((v: string) => v !== value))
                                }
                              }}
                              className="w-4 h-4 text-primary-600 rounded"
                            />
                          )}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  {errors.need_types && <p className="text-red-500 text-xs mt-1">{errors.need_types.message}</p>}
                </div>

                <div>
                  <label className="label">ملاحظات <span className="text-gray-400">(اختياري)</span></label>
                  <textarea {...register('notes')} rows={3} className="input resize-none" placeholder="أي معلومات إضافية مهمة عن الأسرة..." />
                </div>

                {/* من رفع الحالة */}
                <div className="bg-gray-50 rounded-xl p-3 text-xs text-gray-500 flex items-center gap-2">
                  <Heart className="w-3.5 h-3.5 text-primary-500 shrink-0" />
                  <span>ستُرفع الحالة باسمك: <span className="font-medium text-gray-700">{profile?.full_name || user?.email?.split('@')[0]}</span></span>
                </div>
              </>
            )}
          </div>

          {/* أزرار التنقل */}
          <div className="p-5 pt-0 flex gap-3 shrink-0">
            {step > 1 && (
              <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-secondary flex-1">
                السابق
              </button>
            )}
            {step < 3 ? (
              <button type="button" onClick={nextStep} className="btn-primary flex-1">
                التالي
              </button>
            ) : (
              <button type="submit" disabled={submitCase.isPending} className="btn-primary flex-1">
                {submitCase.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> <span>جاري الإرسال...</span></>
                ) : (
                  'رفع الحالة 💚'
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
