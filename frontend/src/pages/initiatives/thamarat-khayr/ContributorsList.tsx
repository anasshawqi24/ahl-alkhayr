import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus, ChevronRight, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { cn, formatAmount, getShareDisplay, formatDate, hasMonthPassed, getPercentageColor, formatNumber } from '@/lib/utils'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import { SHARE_AMOUNT_YER } from '@/types'
import type { Contributor, Donation, Currency } from '@/types'
import toast from 'react-hot-toast'

export default function ContributorsList() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const {
    initiative,
    thamaratRole,
    isSupervisor,
    isGeneralSupervisor,
    isManagement,
    isDirector,
  } = useThamaratContext()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const canManageContributors = isManagement
  const canDelete = isDirector

  // جلب مشرفي وأعضاء مبادرة ثمرة خير فقط (معزول عن باقي المبادرات)
  const { data: teamMembers = [] } = useQuery({
    queryKey: ['thamarat-transfer-supervisors', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('user_id, profiles!initiative_members_user_id_fkey(id, full_name)')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)

      return (data ?? [])
        .map((m) => (m.profiles as unknown as { id: string; full_name: string } | null))
        .filter((p): p is { id: string; full_name: string } => Boolean(p))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
    },
    enabled: canManageContributors && !!initiative,
  })

  const transferContributor = useMutation({
    mutationFn: async ({ id, supervisorId }: { id: string; supervisorId: string }) => {
      const { error } = await supabase.from('contributors').update({ supervisor_id: supervisorId }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم نقل المساهم للمشرف الجديد ✅')
      queryClient.invalidateQueries({ queryKey: ['contributors-list'] })
      queryClient.invalidateQueries({ queryKey: ['supervisors-view'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر نقل المساهم'),
  })

  const deleteContributor = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('contributors').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم حذف المساهم')
      queryClient.invalidateQueries({ queryKey: ['contributors-list'] })
      queryClient.invalidateQueries({ queryKey: ['thamarat-stats'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر حذف المساهم'),
  })

  // جلب المساهمين
  const { data: contributors = [], isLoading } = useQuery({
    queryKey: ['contributors-list', user?.id, thamaratRole, initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      let query = supabase
        .from('contributors')
        .select(`
          *,
          donations (
            id, amount, currency, donation_date, payment_method
          )
        `)
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)
        .order('full_name')

      if (isSupervisor) {
        query = query.eq('supervisor_id', user!.id)
      }

      const { data } = await query
      return (data ?? []) as (Contributor & { donations: Donation[] })[]
    },
    enabled: !!initiative,
  })

  const filteredContributors = contributors.filter((c) =>
    c.full_name.includes(search) ||
    c.phones?.some((p: string) => p.includes(search))
  )

  const getLastDonation = (c: Contributor & { donations: Donation[] }) => {
    if (!c.donations?.length) return null
    return [...c.donations].sort((a, b) =>
      new Date(b.donation_date).getTime() - new Date(a.donation_date).getTime()
    )[0]
  }

  const getMonthlyTotal = (c: Contributor & { donations: Donation[] }) => {
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)

    return (c.donations ?? [])
      .filter((d) => new Date(d.donation_date) >= startOfMonth)
      .reduce((sum, d) => {
        const rates: Record<string, number> = { YER: 1, SAR: 530, USD: 2000 }
        return sum + d.amount * (rates[d.currency] ?? 1)
      }, 0)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800 flex-1">
          {isSupervisor ? 'مساهمونك' : 'المساهمون'}
        </h2>
        {(isSupervisor || isGeneralSupervisor || canManageContributors) && (
          <button
            onClick={() => navigate('../contributors/add')}
            className="btn-primary btn-sm"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة</span>
          </button>
        )}
      </div>

      {!isLoading && (
        <div className="bg-primary-50 rounded-2xl p-3 flex items-center gap-4">
          <div className="text-center flex-1">
            <p className="text-xl font-bold text-primary-800 num-ltr">{formatNumber(filteredContributors.length)}</p>
            <p className="text-xs text-primary-600">مساهم</p>
          </div>
          <div className="w-px h-10 bg-primary-200" />
          <div className="text-center flex-1">
            <p className="text-xl font-bold text-primary-800 num-ltr">
              {formatNumber(filteredContributors.length * SHARE_AMOUNT_YER)}
            </p>
            <p className="text-xs text-primary-600">هدف الشهر (ر.ي)</p>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="بحث بالاسم أو الجوال..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input pr-10"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card animate-pulse h-20 bg-gray-100" />
          ))}
        </div>
      ) : filteredContributors.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-2">لا يوجد مساهمون</p>
          {isSupervisor && (
            <button
              onClick={() => navigate('../contributors/add')}
              className="btn-primary btn-sm mt-2"
            >
              إضافة مساهم
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredContributors.map((c) => {
            const lastDonation = getLastDonation(c)
            const isLate = hasMonthPassed(lastDonation?.donation_date ?? null)
            const monthlyTotal = getMonthlyTotal(c)
            const monthlyPercentage = Math.round((monthlyTotal / SHARE_AMOUNT_YER) * 100)
            const colors = getPercentageColor(monthlyPercentage)
            const isExpanded = expandedId === c.id

            return (
              <div key={c.id} className="card p-0 overflow-hidden">
                <button
                  className="w-full p-4 text-right"
                  onClick={() => setExpandedId(isExpanded ? null : c.id)}
                >
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      'w-2 h-2 rounded-full shrink-0',
                      isLate ? 'bg-red-500' : 'bg-green-500'
                    )} />

                    <div className="flex-1 min-w-0">
                      {!isGeneralSupervisor ? (
                        <>
                          <p className="font-bold text-gray-800 text-sm truncate">{c.full_name}</p>
                          <p className="text-xs text-gray-500 num-ltr">{c.phones?.[0]}</p>
                        </>
                      ) : (
                        <p className="font-bold text-gray-800 text-sm">مساهم #{c.id.slice(-4)}</p>
                      )}
                    </div>

                    <div className="text-left shrink-0">
                      <span className={cn('text-sm font-bold num-ltr', colors.text)}>
                        {monthlyPercentage}%
                      </span>
                      <p className="text-xs text-gray-500 num-ltr">{formatAmount(monthlyTotal, 'YER')}</p>
                    </div>

                    {isExpanded
                      ? <ChevronUp className="w-4 h-4 text-gray-400 shrink-0" />
                      : <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
                    }
                  </div>

                  <div className="mt-2 progress-bar">
                    <div
                      className={cn('progress-fill', colors.bg)}
                      style={{ width: `${Math.min(monthlyPercentage, 100)}%` }}
                    />
                  </div>
                </button>

                {isExpanded && !isGeneralSupervisor && (
                  <div className="border-t border-gray-100 px-4 pb-4 pt-3 space-y-3">
                    {isLate && (
                      <div className="flex items-center gap-2 bg-orange-50 rounded-xl p-2.5">
                        <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0" />
                        <p className="text-xs text-orange-700">
                          لم يتبرع منذ أكثر من 30 يوم
                        </p>
                      </div>
                    )}

                    {lastDonation && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">آخر تبرع:</span>
                        <div className="text-left">
                          <span className="font-medium text-gray-700 num-ltr">
                            {formatAmount(lastDonation.amount, lastDonation.currency as Currency)}
                          </span>
                          <span className="text-gray-400 mx-1">·</span>
                          <span className="text-gray-500">{formatDate(lastDonation.donation_date)}</span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500">الأسهم الشهرية:</span>
                      <span className="font-bold text-primary-700 num-ltr">
                        {getShareDisplay(monthlyTotal, 'YER')}
                      </span>
                    </div>

                    {(isSupervisor || isGeneralSupervisor || canManageContributors) && (
                      <div className="space-y-2 pt-1">
                        <div className="flex gap-2">
                          <button
                            onClick={() => navigate('../donations/add', { state: { contributorId: c.id } })}
                            className="btn-primary btn-sm flex-1"
                          >
                            تسجيل تبرع
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => {
                                if (window.confirm(`هل أنت متأكد من حذف المساهم "${c.full_name}"؟`)) {
                                  deleteContributor.mutate(c.id)
                                }
                              }}
                              className="btn-danger btn-sm"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                        {canManageContributors && teamMembers.length > 0 && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-500 shrink-0">نقل لمشرف:</span>
                            <select
                              value={c.supervisor_id}
                              onChange={(e) => transferContributor.mutate({ id: c.id, supervisorId: e.target.value })}
                              className="input py-1.5 text-xs flex-1"
                            >
                              {teamMembers.map((p) => (
                                <option key={p.id} value={p.id}>{p.full_name}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
