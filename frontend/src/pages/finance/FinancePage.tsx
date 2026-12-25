import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { Wallet, Sprout } from 'lucide-react'
import { cn, formatAmount, formatNumber, getPercentageColor } from '@/lib/utils'
import { convertToYER, SHARE_AMOUNT_YER } from '@/types'

export default function FinancePage() {
  const [period, setPeriod] = useState<'month' | 'year'>('month')

  const { data, isLoading } = useQuery({
    queryKey: ['finance-overview', period],
    queryFn: async () => {
      const now = new Date()
      let startDate: string
      if (period === 'month') {
        startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
      } else {
        startDate = new Date(now.getFullYear(), 0, 1).toISOString()
      }

      // جميع التبرعات في الفترة
      const { data: donations } = await supabase
        .from('donations')
        .select('amount, currency, supervisor_id, initiative_id, donation_date, payment_method')
        .gte('donation_date', startDate)
        .order('donation_date', { ascending: false })

      // إجمالي المساهمين
      const { count: contributorCount } = await supabase
        .from('contributors')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true)

      const total = (donations ?? []).reduce((sum, d) => sum + convertToYER(d.amount, d.currency), 0)
      const goal = (contributorCount ?? 0) * SHARE_AMOUNT_YER * (period === 'year' ? 12 : 1)
      const percentage = goal > 0 ? Math.round((total / goal) * 100) : 0

      // تجميع حسب طريقة الدفع
      const byMethod: Record<string, number> = {}
      for (const d of donations ?? []) {
        byMethod[d.payment_method] = (byMethod[d.payment_method] ?? 0) + convertToYER(d.amount, d.currency)
      }

      return {
        total,
        goal,
        percentage,
        donationCount: donations?.length ?? 0,
        contributorCount: contributorCount ?? 0,
        byMethod,
      }
    },
  })

  const colors = data ? getPercentageColor(data.percentage) : { text: 'text-gray-500', bg: 'bg-gray-300', badge: 'badge-gray' }

  const METHOD_LABELS: Record<string, string> = {
    cash: '💵 كاش', jawwal: '📱 جيب', karimi: '📲 كريمي', transfer: '🏦 حوالة',
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-green-50 rounded-2xl flex items-center justify-center">
          <Wallet className="w-5 h-5 text-green-600" />
        </div>
        <h2 className="text-lg font-bold text-gray-800">الإدارة المالية</h2>
      </div>

      {/* تبديل الفترة */}
      <div className="flex bg-gray-100 rounded-2xl p-1">
        {(['month', 'year'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={cn(
              'flex-1 py-2.5 rounded-xl text-sm font-medium transition-all',
              period === p ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
            )}
          >
            {p === 'month' ? 'هذا الشهر' : 'هذه السنة'}
          </button>
        ))}
      </div>

      {/* البطاقة الرئيسية */}
      {!isLoading && data && (
        <>
          <div className="bg-gradient-to-br from-green-700 to-green-900 rounded-3xl p-5 text-white">
            <p className="text-green-200 text-sm mb-2">إجمالي المبلغ المجموع</p>
            <p className="text-3xl font-bold num-ltr mb-1">{formatAmount(data.total, 'YER')}</p>
            <p className="text-green-300 text-sm mb-4">من أصل {formatAmount(data.goal, 'YER')} هدف</p>

            <div className="progress-bar bg-white/20">
              <div
                className={cn('progress-fill', data.percentage >= 100 ? 'bg-green-300' : 'bg-yellow-400')}
                style={{ width: `${Math.min(data.percentage, 100)}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-sm">
              <span className="text-green-200">التحقيق</span>
              <span className={cn('font-bold num-ltr', data.percentage >= 100 ? 'text-green-300' : 'text-yellow-300')}>
                {data.percentage}%
              </span>
            </div>
          </div>

          {/* إحصائيات */}
          <div className="grid grid-cols-2 gap-3">
            <div className="card text-center">
              <p className="text-2xl font-bold text-gray-900 num-ltr">{formatNumber(data.donationCount)}</p>
              <p className="text-xs text-gray-500">عملية تبرع</p>
            </div>
            <div className="card text-center">
              <p className="text-2xl font-bold text-gray-900 num-ltr">{formatNumber(data.contributorCount)}</p>
              <p className="text-xs text-gray-500">مساهم نشط</p>
            </div>
          </div>

          {/* التوزيع حسب طريقة الدفع */}
          <div className="card space-y-3">
            <h3 className="font-bold text-gray-700 text-sm">📊 توزيع طرق الدفع</h3>
            {Object.entries(data.byMethod).map(([method, amount]) => {
              const pct = data.total > 0 ? Math.round((amount / data.total) * 100) : 0
              return (
                <div key={method}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-600">{METHOD_LABELS[method] ?? method}</span>
                    <span className="font-medium num-ltr">{formatAmount(amount, 'YER')} ({pct}%)</span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill bg-green-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>

          {/* مبادرات */}
          <div className="card flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-50 rounded-xl flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5 text-primary-600" />
            </div>
            <div>
              <p className="font-bold text-sm text-gray-800">ثمرة خير</p>
              <p className="text-xs text-gray-500">المبادرة الرئيسية النشطة</p>
            </div>
            <span className={cn('badge mr-auto', colors.badge)}>{data.percentage}%</span>
          </div>
        </>
      )}

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-24 bg-gray-100" />)}
        </div>
      )}
    </div>
  )
}
