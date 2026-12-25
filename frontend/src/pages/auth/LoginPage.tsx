import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, Heart, Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { TECH_SUPPORT_WHATSAPP_URL } from '@/types'
import toast from 'react-hot-toast'

const loginSchema = z.object({
  phone: z.string().min(9, 'رقم الجوال غير صحيح'),
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
})

type LoginForm = z.infer<typeof loginSchema>

export default function LoginPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [showPass, setShowPass] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true)
    const { error } = await signIn(data.phone, data.password)
    setIsLoading(false)

    if (error) {
      const msg = error.message?.toLowerCase() ?? ''
      if (msg.includes('invalid login credentials')) {
        toast.error('رقم الجوال أو كلمة المرور غير صحيحة')
      } else if (msg.includes('email not confirmed')) {
        toast.error('الحساب غير مؤكد في Supabase — تأكد من تفعيل Auto Confirm User')
      } else if (msg.includes('fetch') || msg.includes('network')) {
        toast.error('تعذر الاتصال بـ Supabase — تأكد من ملف .env')
      } else {
        toast.error(error.message || 'حدث خطأ أثناء تسجيل الدخول')
      }
      return
    }

    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-screen min-h-dvh bg-gradient-to-br from-primary-700 via-primary-800 to-primary-900 flex items-center justify-center p-4">
      {/* خلفية زخرفية */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-white/5 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-gold-500/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm">
        {/* الشعار */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-white/10 backdrop-blur-sm rounded-3xl mb-4 border border-white/20">
            <Heart className="w-10 h-10 text-gold-400 fill-gold-400" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-1">أهل الخير</h1>
          <p className="text-primary-200 text-sm">نظام إدارة المبادرات الخيرية</p>
        </div>

        {/* بطاقة تسجيل الدخول */}
        <div className="bg-white/10 backdrop-blur-md rounded-3xl p-6 border border-white/20 shadow-2xl">
          <h2 className="text-xl font-bold text-white mb-6 text-center">تسجيل الدخول</h2>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* رقم الجوال */}
            <div>
              <label className="block text-sm font-medium text-primary-100 mb-1.5">
                رقم الجوال
              </label>
              <input
                type="tel"
                inputMode="tel"
                placeholder="7xxxxxxxx"
                {...register('phone')}
                className={cn(
                  'input bg-white/10 border-white/20 text-white placeholder-white/40',
                  'focus:ring-gold-400 focus:bg-white/15',
                  errors.phone && 'border-red-400'
                )}
                dir="ltr"
              />
              {errors.phone && (
                <p className="text-red-300 text-xs mt-1">{errors.phone.message}</p>
              )}
            </div>

            {/* كلمة المرور */}
            <div>
              <label className="block text-sm font-medium text-primary-100 mb-1.5">
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  {...register('password')}
                  className={cn(
                    'input bg-white/10 border-white/20 text-white placeholder-white/40',
                    'focus:ring-gold-400 focus:bg-white/15 pl-10',
                    errors.password && 'border-red-400'
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-red-300 text-xs mt-1">{errors.password.message}</p>
              )}
            </div>

            {/* زر الدخول */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-gold-500 hover:bg-gold-400 text-primary-900 font-bold rounded-xl
                         transition-all duration-200 active:scale-95 disabled:opacity-70
                         flex items-center justify-center gap-2 mt-6 text-sm"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري الدخول...</span>
                </>
              ) : (
                'دخول'
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-primary-300 text-xs mt-6">
          <a
            href={TECH_SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noreferrer"
            className="text-primary-300 hover:text-primary-200 no-underline transition-colors"
          >
            للتواصل مع الدعم الفني انقر هنا
          </a>
        </p>
      </div>
    </div>
  )
}
