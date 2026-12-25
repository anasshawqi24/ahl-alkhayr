import { useQuery } from '@tanstack/react-query'
import { supabase, createIsolatedAuthClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { toLatinNumerals } from '@/lib/utils'
import type { Initiative, InitiativeRole } from '@/types'

export type InitiativeAccessRole = 'super_admin' | InitiativeRole | null

export const INITIATIVE_SLUG_MAP: Record<string, string> = {
  thamarat_khayr: 'thamarat-khayr',
  noor_alfajr: 'noor-alfajr',
  kiswat_alkarama: 'kiswat-alkarama',
  taj_alwaqar: 'taj-alwaqar',
  dawat_athar: 'dawat-athar',
  iftar_alsaim: 'iftar-alsaim',
}

export function getInitiativePath(name: string): string {
  const slug = INITIATIVE_SLUG_MAP[name] ?? name.replace(/_/g, '-')
  return `/initiatives/${slug}`
}

export interface AccessibleInitiative {
  initiative: Initiative
  role: 'super_admin' | InitiativeRole
}

export function useUserInitiatives() {
  const { user, role } = useAuth()
  const isSuperAdmin = role === 'super_admin'

  const { data: initiatives = [], isLoading: initiativesLoading } = useQuery({
    queryKey: ['initiatives-all'],
    queryFn: async () => {
      const { data } = await supabase
        .from('initiatives')
        .select('*')
        .eq('is_active', true)
        .order('created_at')
      return (data ?? []) as Initiative[]
    },
    enabled: !!user,
  })

  const { data: memberships = [], isLoading: membershipsLoading } = useQuery({
    queryKey: ['my-initiative-memberships', user?.id],
    queryFn: async () => {
      if (!user) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('id, initiative_id, role, is_active')
        .eq('user_id', user.id)
        .eq('is_active', true)
      return (data ?? []) as { id: string; initiative_id: string; role: InitiativeRole; is_active: boolean }[]
    },
    enabled: !!user,
  })

  const membershipByInitId = new Map<string, InitiativeRole>()
  for (const m of memberships) {
    membershipByInitId.set(m.initiative_id, m.role)
  }

  const accessibleInitiatives: AccessibleInitiative[] = initiatives
    .filter((init) => isSuperAdmin || membershipByInitId.has(init.id))
    .map((init) => ({
      initiative: init,
      role: isSuperAdmin ? 'super_admin' : membershipByInitId.get(init.id)!,
    }))

  const getInitiativeRoleByName = (initiativeName: string): InitiativeAccessRole => {
    if (!user) return null
    if (isSuperAdmin) return 'super_admin'
    const init = initiatives.find((i) => i.name === initiativeName)
    if (!init) return null
    return membershipByInitId.get(init.id) ?? null
  }

  return {
    initiatives,
    memberships,
    accessibleInitiatives,
    getInitiativeRoleByName,
    isLoading: initiativesLoading || membershipsLoading,
  }
}

export function useInitiativeContext(initiativeName: string) {
  const { user, role: systemRole } = useAuth()
  const isSuperAdmin = systemRole === 'super_admin'

  const { data: initiative = null, isLoading: initLoading } = useQuery({
    queryKey: ['initiative', initiativeName],
    queryFn: async () => {
      const { data } = await supabase
        .from('initiatives')
        .select('*')
        .eq('name', initiativeName)
        .maybeSingle()
      return data as Initiative | null
    },
    enabled: !!user,
  })

  const { data: initiativeRole = null, isLoading: roleLoading } = useQuery({
    queryKey: ['initiative-role', initiativeName, user?.id, systemRole],
    queryFn: async (): Promise<InitiativeAccessRole> => {
      if (!user) return null
      if (systemRole === 'super_admin') return 'super_admin'

      const { data, error } = await supabase.rpc('get_initiative_role_by_name', {
        p_initiative_name: initiativeName,
      })
      if (error || !data) return null
      return data as InitiativeAccessRole
    },
    enabled: !!user,
  })

  const effectiveRole: InitiativeAccessRole = isSuperAdmin ? 'super_admin' : initiativeRole

  return {
    initiative,
    initiativeRole: effectiveRole,
    hasAccess: effectiveRole !== null,
    isLoading: initLoading || roleLoading,
    isSuperAdmin: effectiveRole === 'super_admin',
    isDirector: effectiveRole === 'director' || effectiveRole === 'super_admin',
    isDeputy: effectiveRole === 'deputy',
    isManagement: effectiveRole === 'super_admin' || effectiveRole === 'director' || effectiveRole === 'deputy',
    isGeneralSupervisor: effectiveRole === 'general_supervisor',
    isSupervisor: effectiveRole === 'supervisor' || effectiveRole === 'general_supervisor',
    isStrictSupervisor: effectiveRole === 'supervisor',
  }
}

export async function addMemberManuallyToInitiative(params: {
  initiativeId: string
  fullName: string
  phone: string
  initRole: InitiativeRole
}): Promise<{ alreadyExisted: boolean; fullName: string }> {
  const cleanName = params.fullName.trim()
  const cleanPhone = toLatinNumerals(params.phone).replace(/\s+/g, '')

  if (cleanName.length < 2) {
    throw new Error('يرجى إدخال الاسم الكامل')
  }
  if (cleanPhone.length < 9) {
    throw new Error('رقم الجوال يجب أن يكون 9 أرقام فأكثر')
  }

  // 1. التحقق وإسناد المستخدم إذا كان مسجلًا مسبقًا بنفس رقم الجوال
  const { data: existingResult, error: assignErr } = await supabase.rpc('assign_existing_user_to_initiative', {
    p_initiative_id: params.initiativeId,
    p_phone: cleanPhone,
    p_init_role: params.initRole,
  })

  if (assignErr) throw assignErr

  const res = existingResult as { found?: boolean; full_name?: string } | null
  if (res?.found) {
    return {
      alreadyExisted: true,
      fullName: res.full_name || cleanName,
    }
  }

  // 2. إنشاء حساب جديد كلمة مروره هي رقم جواله
  const email = `${cleanPhone}@ahl-alkhayr.app`
  const profileRole =
    params.initRole === 'director'
      ? 'initiative_director'
      : params.initRole === 'deputy'
        ? 'initiative_deputy'
        : params.initRole === 'general_supervisor'
          ? 'general_supervisor'
          : 'supervisor'

  const isolatedClient = createIsolatedAuthClient()
  const { data: authData, error: authError } = await isolatedClient.auth.signUp({
    email,
    password: cleanPhone,
    options: {
      data: {
        full_name: cleanName,
        phone: cleanPhone,
        role: profileRole,
        must_change_password: true,
      },
    },
  })

  if (authError) throw authError
  if (!authData.user || (authData.user.identities && authData.user.identities.length === 0)) {
    throw new Error('رقم الجوال مسجل مسبقًا — حاول مرة أخرى')
  }

  const { error: finErr } = await supabase.rpc('finalize_initiative_member', {
    p_user_id: authData.user.id,
    p_initiative_id: params.initiativeId,
    p_full_name: cleanName,
    p_phone: cleanPhone,
    p_init_role: params.initRole,
  })

  if (finErr) throw finErr

  return {
    alreadyExisted: false,
    fullName: cleanName,
  }
}
