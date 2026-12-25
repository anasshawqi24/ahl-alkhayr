import React, { useState } from 'react'
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import toast from 'react-hot-toast'

export default function ForcePasswordChangePage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (newPassword.length < 6) {
      toast.error('كلمة المرور الجديدة يجب أن تكون 6 أحرف/أرقام على الأقل')
      return
    }
    if (profile?.phone && newPassword === profile.phone) {
      toast.error('يرجى اختيار كلمة مرور جديدة مختلفة عن رقم جوالك')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('كلمتا المرور غير متطابقتين')
      return
    }

    setIsSaving(true)
    try {
      const { error: authErr } = await supabase.auth.updateUser({ password: newPassword })
      if (authErr) throw authErr

      const { error: rpcErr } = await supabase.rpc('complete_password_change')
      if (rpcErr) throw rpcErr

      await refreshProfile()
      toast.success('تم تعيين كلمة المرور الجديدة بنجاح ✅')
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور'
      toast.error(message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="min-h-screen min-h-dvh bg-gradient-to-br from-primary-700 via-primary-800 to-primary-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldCheck className="w-8 h-8 text-primary-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-800">تعيين كلمة المرور الجديدة</h1>
          <p className="text-xs text-gray-500 leading-relaxed">
            مرحبًا <span className="font-bold text-gray-700">{profile?.full_name || 'بك'}</span>،
            لأمان حسابك عند أول تسجيل دخول (أو بعد إعادة التعيين)، يرجى تغيير كلمة المرور الافتراضية الآن.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">كلمة المرور الجديدة</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="6 أحرف/أرقام على الأقل"
                className="input pl-10"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="label">تأكيد كلمة المرور الجديدة</label>
            <input
              type={showPass ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="أعد كتابة كلمة المرور"
              className="input"
            />
          </div>

          <button type="submit" disabled={isSaving} className="btn-primary w-full">
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري الحفظ...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>حفظ كلمة المرور والدخول</span>
              </>
            )}
          </button>
        </form>

        <button
          type="button"
          onClick={() => signOut()}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </div>
  )
}
