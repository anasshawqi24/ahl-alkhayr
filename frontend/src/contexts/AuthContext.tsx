import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { toLatinNumerals } from '@/lib/utils'
import type { Profile, UserRole } from '@/types'

interface AuthContextType {
  session: Session | null
  user: User | null
  profile: Profile | null
  role: UserRole | null
  profileError: string | null
  isLoading: boolean
  signIn: (phone: string, password: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const fetchProfile = useCallback(async (authUser: User) => {
    setProfileError(null)
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle()

    if (data) {
      return data as Profile
    }

    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching profile:', error)
      setProfileError(error.message)
      return null
    }

    // إذا لم يكن للمستخدم سجل في profiles بعد (مثلاً أُنشئ قبل تشغيل الـ SQL)، ننشئ له سجلًا افتراضيًا
    const emailPrefix = authUser.email?.split('@')[0] ?? ''
    const fallbackName =
      (authUser.user_metadata?.full_name as string | undefined) ||
      (emailPrefix ? `مستخدم ${emailPrefix}` : 'مستخدم جديد')
    const fallbackPhone =
      (authUser.user_metadata?.phone as string | undefined) || emailPrefix || null

    const { data: inserted, error: insertError } = await supabase
      .from('profiles')
      .insert({
        id: authUser.id,
        full_name: fallbackName,
        phone: fallbackPhone,
        role: 'supervisor',
        is_active: true,
      })
      .select('*')
      .maybeSingle()

    if (inserted) return inserted as Profile

    if (insertError) {
      console.error('Error creating fallback profile:', insertError)
      setProfileError(insertError.message)
    }

    return null
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!user) return
    const p = await fetchProfile(user)
    if (p) setProfile(p)
  }, [user, fetchProfile])

  useEffect(() => {
    // جلب الجلسة الحالية
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        const p = await fetchProfile(session.user)
        setProfile(p)
      }
      setIsLoading(false)
    })

    // الاستماع للتغييرات في حالة المصادقة
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSession(session)
        setUser(session?.user ?? null)
        if (session?.user) {
          const p = await fetchProfile(session.user)
          setProfile(p)
        } else {
          setProfile(null)
        }
        setIsLoading(false)
      }
    )

    return () => subscription.unsubscribe()
  }, [fetchProfile])

  const signIn = async (phone: string, password: string) => {
    // نستخدم البريد الإلكتروني كـ email في Supabase ولكن نخزن الجوال في profile
    const normalizedPhone = toLatinNumerals(phone).replace(/\s+/g, '')
    const email = `${normalizedPhone}@ahl-alkhayr.app`
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error as Error | null }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }

  const value: AuthContextType = {
    session,
    user,
    profile,
    role: profile?.role ?? null,
    profileError,
    isLoading,
    signIn,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

// Hook للتحقق من الصلاحيات
export function useHasRole(allowedRoles: UserRole[]): boolean {
  const { role } = useAuth()
  if (!role) return false
  return allowedRoles.includes(role)
}

export function useIsAdmin(): boolean {
  return useHasRole(['super_admin'])
}

export function useIsTechSupportOrAdmin(): boolean {
  return useHasRole(['super_admin', 'tech_support'])
}

export function useIsFinanceOrAdmin(): boolean {
  return useHasRole(['super_admin', 'finance_manager'])
}
