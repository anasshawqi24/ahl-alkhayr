import { useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Trash2, ExternalLink } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { formatAmount, formatDate, getShareDisplay } from '@/lib/utils'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import type { Currency, Donation } from '@/types'
import toast from 'react-hot-toast'

const METHOD_LABELS: Record<string, string> = {
  cash: '💵 كاش',
  jawwal: '📱 جيب',
  karimi: '📲 كريمي',
  transfer: '🏦 حوالة',
}

export default function DonationsList() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const {
    initiative,
    thamaratRole,
    isSupervisor,
    isGeneralSupervisor,
    isDirector,
  } = useThamaratContext()
  const queryClient = useQueryClient()

  const canDeleteAll = isDirector
  const canAdd = true

  const { data: donations = [], isLoading } = useQuery({
    queryKey: ['thamarat-donations', user?.id, thamaratRole, initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      let query = supabase
        .from('donations')
        .select(`
          *,
          contributors(full_name),
          recipient:profiles!donations_recipient_id_fkey(full_name)
        `)
        .eq('initiative_id', initiative.id)
        .order('donation_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100)

      if (isSupervisor) {
        query = query.eq('supervisor_id', user!.id)
      }

      const { data } = await query
      return (data ?? []) as unknown as (Donation & {
        contributors: { full_name: string } | null
        recipient: { full_name: string } | null
      })[]
    },
    enabled: !!initiative,
  })

  const deleteDonation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('donations').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم حذف التبرع')
      queryClient.invalidateQueries({ queryKey: ['thamarat-donations'] })
      queryClient.invalidateQueries({ queryKey: ['thamarat-stats'] })
      queryClient.invalidateQueries({ queryKey: ['contributors-list'] })
    },
    onError: (err: Error) => toast.error(err.message || 'لا تملك صلاحية الحذف'),
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800 flex-1">سجل التبرعات</h2>
        {canAdd && (
          <button onClick={() => navigate('../donations/add')} className="btn-primary btn-sm">
            <Plus className="w-4 h-4" />
            <span>تسجيل تبرع</span>
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-20 bg-gray-100" />)}
        </div>
      ) : donations.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-2">لا توجد تبرعات مسجلة بعد</p>
          {canAdd && (
            <button onClick={() => navigate('../donations/add')} className="btn-primary btn-sm mt-2">
              تسجيل أول تبرع
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {donations.map((d) => {
            const hideDonorName = isGeneralSupervisor && d.supervisor_id !== user?.id
            return (
              <div key={d.id} className="card space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-800 truncate">
                      {hideDonorName ? 'مساهم' : (d.contributors?.full_name ?? 'مساهم')}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {METHOD_LABELS[d.payment_method] ?? d.payment_method} · {formatDate(d.donation_date)}
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <p className="font-bold text-sm text-primary-700 num-ltr">
                      {formatAmount(d.amount, d.currency as Currency)}
                    </p>
                    <p className="text-xs font-bold text-gold-700 num-ltr">
                      {getShareDisplay(d.amount, d.currency as Currency)}
                    </p>
                  </div>
                </div>

                {d.payment_method === 'transfer' && (
                  <div className="bg-gray-50 rounded-xl px-3 py-2 text-xs text-gray-600 space-y-0.5">
                    {d.transfer_company && <p>الصرافة: {d.transfer_company} {d.transfer_number ? `· رقم: ${d.transfer_number}` : ''}</p>}
                    {d.recipient?.full_name && <p>المستلم: {d.recipient.full_name}</p>}
                  </div>
                )}

                {d.notes && <p className="text-xs text-gray-500">{d.notes}</p>}

                <div className="flex items-center justify-between pt-1">
                  {d.attachment_url ? (
                    <a
                      href={d.attachment_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>عرض المرفق</span>
                    </a>
                  ) : <span />}

                  {(canDeleteAll || d.supervisor_id === user?.id) && (
                    <button
                      onClick={() => {
                        if (window.confirm('هل أنت متأكد من حذف هذا التبرع؟')) {
                          deleteDonation.mutate(d.id)
                        }
                      }}
                      className="text-xs text-red-500 hover:bg-red-50 px-2 py-1 rounded-lg inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
