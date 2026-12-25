import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useUserInitiatives } from '@/hooks/useInitiatives'
import { SHARE_AMOUNT_YER, convertToYER } from '@/types'

interface DashboardStats {
  totalContributors: number
  totalDonated: number
  monthlyGoal: number
  pendingCases: number
  thamaratPercentage: number
  totalUsers: number
  canSeeFinanceStats: boolean
  canSeePendingCases: boolean
}

export function useDashboardStats() {
  const { user, role } = useAuth()
  const { getInitiativeRoleByName } = useUserInitiatives()
  const thamaratRole = getInitiativeRoleByName('thamarat_khayr')

  const canSeeFinanceStats =
    role === 'super_admin' ||
    role === 'finance_manager' ||
    thamaratRole !== null

  const canSeePendingCases = role === 'super_admin' || role === 'operations'
  const canSeeUsersCount = role === 'super_admin' || role === 'tech_support'

  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard-stats', user?.id, role, thamaratRole],
    queryFn: async (): Promise<DashboardStats> => {
      const now = new Date()
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()

      let totalContributors = 0
      let totalDonatedYER = 0
      let monthlyGoal = 0
      let percentage = 0

      if (canSeeFinanceStats) {
        const { count: contributorCount } = await supabase
          .from('contributors')
          .select('*', { count: 'exact', head: true })
          .eq('is_active', true)

        const { data: donations } = await supabase
          .from('donations')
          .select('amount, currency')
          .gte('donation_date', startOfMonth)

        if (donations) {
          totalDonatedYER = donations.reduce((sum, d) => {
            return sum + convertToYER(d.amount, d.currency as 'YER' | 'SAR' | 'USD')
          }, 0)
        }

        totalContributors = contributorCount ?? 0
        monthlyGoal = totalContributors * SHARE_AMOUNT_YER
        percentage = monthlyGoal > 0 ? Math.round((totalDonatedYER / monthlyGoal) * 100) : 0
      }

      let pendingCases = 0
      if (canSeePendingCases) {
        const { count } = await supabase
          .from('families')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending')
        pendingCases = count ?? 0
      }

      let totalUsers = 0
      if (canSeeUsersCount) {
        const { count } = await supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
        totalUsers = count ?? 0
      }

      return {
        totalContributors,
        totalDonated: totalDonatedYER,
        monthlyGoal,
        pendingCases,
        thamaratPercentage: percentage,
        totalUsers,
        canSeeFinanceStats,
        canSeePendingCases,
      }
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  })

  return { stats, isLoading }
}
