import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useInitiativeContext } from '@/hooks/useInitiatives'
import { SHARE_AMOUNT_YER, convertToYER } from '@/types'

export const THAMARAT_INITIATIVE_NAME = 'thamarat_khayr'

export function useThamaratContext() {
  const ctx = useInitiativeContext(THAMARAT_INITIATIVE_NAME)

  return {
    initiative: ctx.initiative,
    thamaratRole: ctx.initiativeRole,
    hasAccess: ctx.hasAccess,
    isLoading: ctx.isLoading,
    isSuperAdmin: ctx.isSuperAdmin,
    isDirector: ctx.isDirector,
    isDeputy: ctx.isDeputy,
    isManagement: ctx.isManagement,
    isGeneralSupervisor: ctx.isGeneralSupervisor,
    isSupervisor: ctx.isStrictSupervisor,
    canCollect: ctx.hasAccess,
  }
}

interface ThamaratStats {
  totalContributors: number
  totalDonated: number
  monthlyGoal: number
  percentage: number
  lateContributors: number
}

export function useThamaratStats() {
  const { user } = useAuth()
  const { initiative, thamaratRole, hasAccess } = useThamaratContext()

  const { data: stats, isLoading } = useQuery({
    queryKey: ['thamarat-stats', user?.id, thamaratRole, initiative?.id],
    queryFn: async (): Promise<ThamaratStats> => {
      if (!initiative || !user || !hasAccess) {
        return {
          totalContributors: 0,
          totalDonated: 0,
          monthlyGoal: 0,
          percentage: 0,
          lateContributors: 0,
        }
      }

      const now = new Date()
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
      const initiativeId = initiative.id

      const isSupOnly = thamaratRole === 'supervisor' || thamaratRole === 'general_supervisor'

      let contributorsQuery = supabase
        .from('contributors')
        .select('id, supervisor_id', { count: 'exact' })
        .eq('initiative_id', initiativeId)
        .eq('is_active', true)

      if (isSupOnly) {
        contributorsQuery = contributorsQuery.eq('supervisor_id', user.id)
      }

      const { data: contributorsData, count: contributorCount } = await contributorsQuery

      let donationsQuery = supabase
        .from('donations')
        .select('amount, currency, contributor_id')
        .eq('initiative_id', initiativeId)
        .gte('donation_date', startOfMonth)

      if (isSupOnly) {
        donationsQuery = donationsQuery.eq('supervisor_id', user.id)
      }

      const { data: donations } = await donationsQuery

      let totalDonatedYER = 0
      if (donations) {
        totalDonatedYER = donations.reduce((sum, d) => {
          return sum + convertToYER(d.amount, d.currency as 'YER' | 'SAR' | 'USD')
        }, 0)
      }

      const total = contributorCount ?? 0
      const monthlyGoal = total * SHARE_AMOUNT_YER
      const percentage = monthlyGoal > 0 ? Math.round((totalDonatedYER / monthlyGoal) * 100) : 0

      let lateCount = 0
      if (contributorsData && contributorsData.length > 0) {
        const contributorIds = contributorsData.map((c) => c.id)
        const { data: recentDonors } = await supabase
          .from('donations')
          .select('contributor_id')
          .eq('initiative_id', initiativeId)
          .gte('donation_date', thirtyDaysAgo)
          .in('contributor_id', contributorIds)

        const recentDonorIds = new Set((recentDonors ?? []).map((d) => d.contributor_id))
        lateCount = contributorIds.filter((id) => !recentDonorIds.has(id)).length
      }

      return {
        totalContributors: total,
        totalDonated: totalDonatedYER,
        monthlyGoal,
        percentage,
        lateContributors: lateCount,
      }
    },
    enabled: !!initiative && !!user && hasAccess,
    staleTime: 1000 * 60 * 3,
  })

  return { stats, isLoading }
}
