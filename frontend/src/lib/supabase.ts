import { createClient } from '@supabase/supabase-js'

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!rawSupabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Please check your .env file.')
}

// إزالة أي مسار زائد مثل /rest/v1/ في حال تم نسخه من تبويب Data API
const supabaseUrl = (() => {
  try {
    return new URL(rawSupabaseUrl.trim()).origin
  } catch {
    return rawSupabaseUrl.trim().replace(/\/+$/, '')
  }
})()

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storage: window.localStorage,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
})

// عميل معزول لإنشاء مستخدمين جدد من لوحة المدير العام دون التأثير على جلسته الحالية
export function createIsolatedAuthClient() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

export type { Session, User } from '@supabase/supabase-js'
