import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ChevronLeft } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useQuery } from '@tanstack/react-query'
import { cn, formatDate } from '@/lib/utils'
import type { Family, FamilyNeedType, FamilyStatus } from '@/types'
import SuggestFamilyButton from '@/components/families/SuggestFamilyButton'

const STATUS_LABELS: Record<FamilyStatus, { label: string; badge: string }> = {
  pending:  { label: 'معلقة',    badge: 'badge-yellow' },
  verified: { label: 'تم التحقق', badge: 'badge-blue' },
  approved: { label: 'معتمدة',   badge: 'badge-green' },
  rejected: { label: 'مرفوضة',  badge: 'badge-red' },
}

const NEED_LABELS: Record<FamilyNeedType, string> = {
  disease: '🏥 مرض',
  rent: '🏠 إيجار',
  debt: '💳 دين',
  food_basket: '🧺 سلة',
}

export default function FamiliesPage() {
  const navigate = useNavigate()
  const { role } = useAuth()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<FamilyStatus | 'all'>('all')

  const isSuperAdmin = role === 'super_admin'

  const { data: families = [], isLoading } = useQuery({
    queryKey: ['families', role, statusFilter],
    queryFn: async () => {
      let query = supabase
        .from('families')
        .select(`*, profiles!families_submitted_by_fkey(full_name)`)
        .order('created_at', { ascending: false })

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter)
      }

      const { data } = await query
      return (data ?? []) as (Family & { profiles: { full_name: string } })[]
    },
  })

  const filtered = families.filter((f) =>
    f.head_name?.includes(search) ||
    f.governorate?.includes(search) ||
    f.city?.includes(search)
  )

  return (
    <div className="space-y-4">
      {/* رأس الصفحة */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">قاعدة الأسر المستفيدة</h2>
        <SuggestFamilyButton variant="button" />
      </div>

      {/* فلاتر البحث */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="بحث بالاسم أو المحافظة..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pr-10"
          />
        </div>

        {/* فلتر الحالة - للمدير العام فقط */}
        {isSuperAdmin && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(['all', 'pending', 'verified', 'approved', 'rejected'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all',
                  statusFilter === s
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                )}
              >
                {s === 'all' ? 'الكل' : STATUS_LABELS[s].label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* القائمة */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-24 bg-gray-100" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-1">لا توجد حالات</p>
          <p className="text-sm">استخدم زر "اقتراح أسرة" لإضافة حالة جديدة</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((family) => (
            <button
              key={family.id}
              onClick={() => navigate(`/families/${family.id}`)}
              className="card w-full text-right hover:shadow-md transition-all active:scale-98"
            >
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    {/* المدير العام يرى الاسم كاملًا، غيره يرى مخفيًا */}
                    <p className="font-bold text-gray-800 text-sm truncate">
                      {isSuperAdmin ? family.head_name : '● ● ● ●'}
                    </p>
                    <span className={cn('badge shrink-0', STATUS_LABELS[family.status]?.badge)}>
                      {STATUS_LABELS[family.status]?.label}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mb-2">
                    {family.governorate} · {family.city} · {family.family_size} أفراد
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(family.need_types ?? []).map((n: FamilyNeedType) => (
                      <span key={n} className="badge badge-blue text-xs">{NEED_LABELS[n]}</span>
                    ))}
                  </div>
                </div>
                <div className="shrink-0 text-left">
                  <p className="text-xs text-gray-400">{formatDate(family.created_at)}</p>
                  {isSuperAdmin && (
                    <p className="text-xs text-gray-400 mt-1">
                      {(family.profiles as { full_name: string })?.full_name}
                    </p>
                  )}
                  <ChevronLeft className="w-4 h-4 text-gray-300 mt-2 mr-auto" />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
