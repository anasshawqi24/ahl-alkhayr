import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ChevronRight, Camera, Upload, X, Loader2, Search } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { cn, formatAmount, getShareDisplay } from '@/lib/utils'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import type { Currency, Contributor, Profile } from '@/types'
import toast from 'react-hot-toast'

const donationSchema = z.object({
  contributor_id: z.string().min(1, 'يجب اختيار مساهم'),
  amount: z.number({ required_error: 'المبلغ مطلوب' }).positive('يجب أن يكون المبلغ أكبر من صفر'),
  currency: z.enum(['YER', 'SAR', 'USD'] as const),
  payment_method: z.enum(['cash', 'jawwal', 'karimi', 'transfer'] as const),
  recipient_id: z.string().optional(),
  transfer_company: z.string().optional(),
  transfer_number: z.string().optional(),
  notes: z.string().optional(),
  donation_date: z.string().min(1, 'التاريخ مطلوب'),
})
  .refine(
    (data) => {
      if (data.payment_method === 'transfer') {
        return data.transfer_company && data.transfer_number && data.recipient_id
      }
      return true
    },
    {
      message: 'بيانات الحوالة مطلوبة',
      path: ['transfer_company'],
    }
  )

type DonationForm = z.infer<typeof donationSchema>

const CURRENCY_LABELS: Record<Currency, string> = { YER: 'ريال يمني', SAR: 'ريال سعودي', USD: 'دولار' }
const METHOD_LABELS: Record<string, string> = {
  cash: '💵 كاش',
  jawwal: '📱 جيب',
  karimi: '📲 كريمي',
  transfer: '🏦 حوالة',
}

export default function AddDonationPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const preselectedId = (location.state as { contributorId?: string } | null)?.contributorId
  const { user } = useAuth()
  const { initiative, thamaratRole, isSupervisor, isGeneralSupervisor } = useThamaratContext()
  const queryClient = useQueryClient()
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedContributor, setSelectedContributor] = useState<Contributor | null>(null)
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<DonationForm>({
    resolver: zodResolver(donationSchema),
    defaultValues: {
      currency: 'YER',
      payment_method: 'cash',
      donation_date: new Date().toISOString().split('T')[0],
    },
  })

  const watchAmount = watch('amount')
  const watchCurrency = watch('currency')
  const watchMethod = watch('payment_method')

  // جلب المساهمين (للمشرف: مساهميه فقط)
  const { data: contributors = [] } = useQuery({
    queryKey: ['my-contributors', user?.id, thamaratRole, initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      let query = supabase
        .from('contributors')
        .select('id, full_name, phones, supervisor_id')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)
        .order('full_name')

      if (isSupervisor || isGeneralSupervisor) {
        query = query.eq('supervisor_id', user!.id)
      }

      const { data } = await query
      return (data ?? []) as Contributor[]
    },
    enabled: !!initiative,
  })

  useEffect(() => {
    if (preselectedId && contributors.length > 0 && !selectedContributor) {
      const found = contributors.find((c) => c.id === preselectedId)
      if (found) {
        setSelectedContributor(found)
        setValue('contributor_id', found.id)
        setSearchTerm(found.full_name)
      }
    }
  }, [preselectedId, contributors, selectedContributor, setValue])

  // جلب قائمة المستلمين (أعضاء مبادرة ثمرة خير + المدير العام والمالي)
  const { data: recipients = [] } = useQuery({
    queryKey: ['recipients', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const [{ data: initMembers }, { data: adminProfiles }] = await Promise.all([
        supabase
          .from('initiative_members')
          .select('profiles!initiative_members_user_id_fkey(id, full_name, role)')
          .eq('initiative_id', initiative.id)
          .eq('is_active', true),
        supabase
          .from('profiles')
          .select('id, full_name, role')
          .in('role', ['super_admin', 'finance_manager'])
          .eq('is_active', true),
      ])

      const map = new Map<string, Profile>()
      for (const m of initMembers ?? []) {
        const p = m.profiles as unknown as Profile | null
        if (p?.id) map.set(p.id, p)
      }
      for (const p of (adminProfiles ?? []) as Profile[]) {
        map.set(p.id, p)
      }
      return Array.from(map.values()).sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
    },
    enabled: watchMethod === 'transfer' && !!initiative,
  })

  // تصفية المساهمين حسب البحث
  const filteredContributors = contributors.filter((c) =>
    c.full_name.includes(searchTerm) ||
    (c.phones && c.phones.some((p: string) => p.includes(searchTerm)))
  )

  const handleContributorSelect = (c: Contributor) => {
    setSelectedContributor(c)
    setValue('contributor_id', c.id)
    setSearchTerm(c.full_name)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAttachmentFile(file)
    const reader = new FileReader()
    reader.onload = () => setAttachmentPreview(reader.result as string)
    reader.readAsDataURL(file)
  }

  const uploadAttachment = async (file: File): Promise<string | null> => {
    const ext = file.name.split('.').pop()
    const path = `donations/${user!.id}/${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('attachments').upload(path, file)
    if (error) {
      console.error('Upload error:', error)
      toast.error('تعذر رفع الصورة المرفقة، سيتم حفظ التبرع بدونها')
      return null
    }
    const { data } = supabase.storage.from('attachments').getPublicUrl(path)
    return data.publicUrl
  }

  const addDonation = useMutation({
    mutationFn: async (data: DonationForm) => {
      let attachmentUrl: string | null = null
      if (attachmentFile) {
        setIsUploading(true)
        attachmentUrl = await uploadAttachment(attachmentFile)
        setIsUploading(false)
      }

      const { error } = await supabase.from('donations').insert({
        contributor_id: data.contributor_id,
        initiative_id: initiative!.id,
        supervisor_id: selectedContributor?.supervisor_id || user!.id,
        amount: data.amount,
        currency: data.currency,
        payment_method: data.payment_method,
        recipient_id: data.recipient_id || null,
        transfer_company: data.transfer_company || null,
        transfer_number: data.transfer_number || null,
        attachment_url: attachmentUrl,
        notes: data.notes || null,
        donation_date: data.donation_date,
      })

      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['thamarat-stats'] })
      queryClient.invalidateQueries({ queryKey: ['thamarat-donations'] })
      queryClient.invalidateQueries({ queryKey: ['contributors-list'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      toast.success('تم تسجيل التبرع بنجاح ✅')
      navigate(-1)
    },
    onError: (error: unknown) => {
      console.error(error)
      const msg = (error as { message?: string })?.message || 'حدث خطأ أثناء تسجيل التبرع'
      toast.error(msg)
    },
  })

  return (
    <div className="space-y-5">
      {/* رأس الصفحة */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800">تسجيل تبرع جديد</h2>
      </div>

      <form onSubmit={handleSubmit((data) => addDonation.mutate(data))} className="space-y-4">

        {/* اختيار المساهم */}
        <div className="card space-y-3">
          <h3 className="font-bold text-gray-700 text-sm">👤 المساهم</h3>

          {!selectedContributor ? (
            <div>
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="ابحث بالاسم أو الجوال..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="input pr-10"
                />
              </div>
              {searchTerm && filteredContributors.length > 0 && (
                <div className="mt-2 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                  {filteredContributors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleContributorSelect(c)}
                      className="w-full text-right px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-0"
                    >
                      <p className="font-medium text-sm text-gray-800">{c.full_name}</p>
                      <p className="text-xs text-gray-500 num-ltr">{c.phones?.[0]}</p>
                    </button>
                  ))}
                </div>
              )}
              {searchTerm && filteredContributors.length === 0 && (
                <p className="text-xs text-gray-400 mt-2 text-center py-2">لا توجد نتائج</p>
              )}
              {errors.contributor_id && (
                <p className="text-red-500 text-xs mt-1">{errors.contributor_id.message}</p>
              )}
            </div>
          ) : (
            <div className="bg-primary-50 rounded-xl p-3 flex items-center justify-between">
              <div>
                <p className="font-bold text-primary-800">{selectedContributor.full_name}</p>
                <p className="text-xs text-primary-600 num-ltr">{selectedContributor.phones?.[0]}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedContributor(null)
                  setValue('contributor_id', '')
                  setSearchTerm('')
                }}
                className="p-1.5 rounded-lg hover:bg-primary-100 transition-colors"
              >
                <X className="w-4 h-4 text-primary-600" />
              </button>
            </div>
          )}
        </div>

        {/* بيانات التبرع */}
        <div className="card space-y-4">
          <h3 className="font-bold text-gray-700 text-sm">💰 بيانات التبرع</h3>

          {/* المبلغ والعملة */}
          <div>
            <label className="label">المبلغ والعملة</label>
            <div className="flex gap-2">
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                {...register('amount', { valueAsNumber: true })}
                className={cn('input flex-1 text-left num-ltr', errors.amount && 'input-error')}
                dir="ltr"
              />
              <Controller
                name="currency"
                control={control}
                render={({ field }) => (
                  <select {...field} className="input w-32 shrink-0">
                    {Object.entries(CURRENCY_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>{label}</option>
                    ))}
                  </select>
                )}
              />
            </div>
            {errors.amount && <p className="text-red-500 text-xs mt-1">{errors.amount.message}</p>}

            {/* عرض الأسهم */}
            {watchAmount > 0 && (
              <div className="mt-2 bg-gold-50 rounded-xl px-3 py-2 flex items-center gap-2">
                <span className="text-gold-700 text-xs">قيمة المساهمة:</span>
                <span className="text-gold-800 font-bold text-sm num-ltr">
                  {getShareDisplay(watchAmount, watchCurrency as Currency)}
                </span>
                <span className="text-gold-600 text-xs mr-auto">
                  ({formatAmount(watchAmount, watchCurrency as Currency)})
                </span>
              </div>
            )}
          </div>

          {/* طريقة الدفع */}
          <div>
            <label className="label">طريقة الدفع</label>
            <Controller
              name="payment_method"
              control={control}
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(METHOD_LABELS).map(([method, label]) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => field.onChange(method)}
                      className={cn(
                        'py-2.5 px-3 rounded-xl border-2 text-sm font-medium transition-all',
                        field.value === method
                          ? 'border-primary-500 bg-primary-50 text-primary-700'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            />
          </div>

          {/* بيانات إضافية حسب طريقة الدفع */}
          {watchMethod === 'transfer' && (
            <div className="space-y-3 bg-gray-50 rounded-xl p-3">
              <p className="text-xs font-medium text-gray-500">تفاصيل الحوالة</p>

              <div>
                <label className="label">شركة الصرافة *</label>
                <input
                  type="text"
                  placeholder="اسم شركة الصرافة"
                  {...register('transfer_company')}
                  className={cn('input', errors.transfer_company && 'input-error')}
                />
                {errors.transfer_company && (
                  <p className="text-red-500 text-xs mt-1">{errors.transfer_company.message}</p>
                )}
              </div>

              <div>
                <label className="label">رقم الحوالة *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="رقم الحوالة"
                  {...register('transfer_number')}
                  className="input num-ltr text-left"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="label">المُستلم *</label>
                <select {...register('recipient_id')} className="input">
                  <option value="">اختر المستلم</option>
                  {recipients.map((r) => (
                    <option key={r.id} value={r.id}>{r.full_name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* رفع صورة */}
          {(watchMethod === 'jawwal' || watchMethod === 'karimi' || watchMethod === 'transfer') && (
            <div>
              <label className="label">
                {watchMethod === 'transfer' ? 'صورة سند الحوالة' : 'صورة الشاشة'}
                {watchMethod !== 'transfer' && <span className="text-gray-400 mr-1">(اختياري)</span>}
              </label>

              {!attachmentPreview ? (
                <div className="border-2 border-dashed border-gray-200 rounded-xl p-4">
                  <div className="flex gap-2 justify-center">
                    <label className="btn btn-secondary btn-sm cursor-pointer">
                      <Camera className="w-4 h-4" />
                      <span>كاميرا</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    <label className="btn btn-secondary btn-sm cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>ملف</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="relative">
                  <img
                    src={attachmentPreview}
                    alt="المرفق"
                    className="w-full max-h-48 object-cover rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => { setAttachmentFile(null); setAttachmentPreview(null) }}
                    className="absolute top-2 left-2 bg-red-500 text-white rounded-full p-1"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* التاريخ */}
          <div>
            <label className="label">تاريخ التبرع</label>
            <input
              type="date"
              {...register('donation_date')}
              className="input"
              dir="ltr"
            />
          </div>

          {/* ملاحظات */}
          <div>
            <label className="label">ملاحظات <span className="text-gray-400">(اختياري)</span></label>
            <textarea
              {...register('notes')}
              rows={2}
              placeholder="أي ملاحظات إضافية..."
              className="input resize-none"
            />
          </div>
        </div>

        {/* زر الإرسال */}
        <button
          type="submit"
          disabled={isSubmitting || isUploading || !initiative}
          className="btn-primary w-full btn-lg"
        >
          {(isSubmitting || isUploading) ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{isUploading ? 'جاري رفع الصورة...' : 'جاري الحفظ...'}</span>
            </>
          ) : (
            'تسجيل التبرع ✅'
          )}
        </button>
      </form>
    </div>
  )
}
