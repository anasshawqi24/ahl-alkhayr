import { ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { cn, formatAmount, formatNumber, getPercentageColor } from '@/lib/utils'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import { SHARE_AMOUNT_YER, convertToYER } from '@/types'
import type { Currency } from '@/types'

interface SupervisorRow {
  id: string
  name: string
  contributorCount: number
  goal: number
  donated: number
  percentage: number
}

export default function SupervisorsView() {
  const navigate = useNavigate()
  const { initiative } = useThamaratContext()

  const { data: supervisors = [], isLoading } = useQuery({
    queryKey: ['supervisors-view', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []

      // جلب المشرفين المعينين في مبادرة ثمرة خير فقط (معزول عن باقي المبادرات)
      const { data: members } = await supabase
        .from('initiative_members')
        .select('user_id, profiles!initiative_members_user_id_fkey(full_name)')
        .eq('initiative_id', initiative.id)
        .in('role', ['supervisor', 'general_supervisor'])
        .eq('is_active', true)

      const supervisorMap = new Map<string, string>()
      for (const m of members ?? []) {
        const p = m.profiles as unknown as { full_name: string } | null
        if (p?.full_name) supervisorMap.set(m.user_id, p.full_name)
      }

      if (supervisorMap.size === 0) return []

      const rows: SupervisorRow[] = []
      const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

      for (const [supId, supName] of supervisorMap.entries()) {
        const { count: cCount } = await supabase
          .from('contributors')
          .select('*', { count: 'exact', head: true })
          .eq('initiative_id', initiative.id)
          .eq('supervisor_id', supId)
          .eq('is_active', true)

        const { data: donations } = await supabase
          .from('donations')
          .select('amount, currency')
          .eq('initiative_id', initiative.id)
          .eq('supervisor_id', supId)
          .gte('donation_date', startOfMonth)

        const donated = (donations ?? []).reduce(
          (sum, d) => sum + convertToYER(d.amount, d.currency as Currency),
          0
        )
        const goal = (cCount ?? 0) * SHARE_AMOUNT_YER
        const percentage = goal > 0 ? Math.round((donated / goal) * 100) : 0

        rows.push({
          id: supId,
          name: supName,
          contributorCount: cCount ?? 0,
          goal,
          donated,
          percentage,
        })
      }

      return rows.sort((a, b) => b.percentage - a.percentage)
    },
    enabled: !!initiative,
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800">لوحة المشرفين</h2>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-24 bg-gray-100" />)}
        </div>
      ) : (
        <div className="space-y-3">
          {supervisors.map((s, index) => {
            const colors = getPercentageColor(s.percentage)
            return (
              <div key={s.id} className="card">
                <div className="flex items-center gap-3 mb-3">
                  <div className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0',
                    index === 0 ? 'bg-gold-100 text-gold-700' :
                    index === 1 ? 'bg-gray-100 text-gray-600' :
                    index === 2 ? 'bg-orange-100 text-orange-600' :
                    'bg-gray-50 text-gray-500'
                  )}>
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-800 text-sm">{s.name}</p>
                    <p className="text-xs text-gray-500 num-ltr">{formatNumber(s.contributorCount)} مساهم</p>
                  </div>
                  <span className={cn('text-base font-bold num-ltr', colors.text)}>
                    {s.percentage}%
                  </span>
                </div>

                <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                  <span>المجموع: <span className="font-medium text-gray-700 num-ltr">{formatAmount(s.donated, 'YER')}</span></span>
                  <span>الهدف: <span className="font-medium text-gray-700 num-ltr">{formatAmount(s.goal, 'YER')}</span></span>
                </div>

                <div className="progress-bar">
                  <div
                    className={cn('progress-fill', colors.bg)}
                    style={{ width: `${Math.min(s.percentage, 100)}%` }}
                  />
                </div>
              </div>
            )
          })}

          {supervisors.length === 0 && (
            <div className="text-center py-16 text-gray-400">
              <p>لا يوجد مشرفون مسجلون في ثمرة خير بعد</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
