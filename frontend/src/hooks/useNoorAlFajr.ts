import { useInitiativeContext } from '@/hooks/useInitiatives'
import type { NoorRole } from '@/types'

export const NOOR_INITIATIVE_NAME = 'noor_alfajr'

export function useNoorContext() {
  const ctx = useInitiativeContext(NOOR_INITIATIVE_NAME)

  return {
    initiative: ctx.initiative,
    noorRole: ctx.initiativeRole as NoorRole,
    hasAccess: ctx.hasAccess,
    isLoading: ctx.isLoading,
    isSuperAdmin: ctx.isSuperAdmin,
    isDirector: ctx.isDirector,
    isDeputy: ctx.isDeputy,
    isManagement: ctx.isManagement,
    isGeneralSupervisor: ctx.isGeneralSupervisor,
    isSupervisor: ctx.isSupervisor,
  }
}

export function getTodayDateString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
