import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Camera, ChevronRight, Loader2, LogOut, Phone, Shield, User, Save, Sprout,
  KeyRound, Eye, EyeOff
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useQuery } from '@tanstack/react-query'
import { getInitials, toLatinNumerals } from '@/lib/utils'
import {
  SYSTEM_ROLE_LABELS,
  INITIATIVE_ROLE_LABELS,
  type InitiativeRole,
} from '@/types'
import toast from 'react-hot-toast'

export default function ProfilePage() {
  const navigate = useNavigate()
  const { user, profile, role, refreshProfile, signOut } = useAuth()

  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)

  // تغيير كلمة المرور
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [isChangingPassword, setIsChangingPassword] = useState(false)

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '')
      setPhone(profile.phone ?? '')
    }
  }, [profile])

  // المبادرات التي ينتمي إليها المستخدم
  const { data: myInitiatives = [] } = useQuery({
    queryKey: ['my-initiatives', user?.id],
    queryFn: async () => {
      if (!user) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('role, initiatives(name_ar)')
        .eq('user_id', user.id)
        .eq('is_active', true)
      return (data ?? []) as unknown as { role: InitiativeRole; initiatives: { name_ar: string } | null }[]
    },
    enabled: !!user,
  })

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user) return

    setIsUploadingAvatar(true)
    try {
      const ext = file.name.split('.').pop() || 'png'
      const path = `avatars/${user.id}/${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage
        .from('attachments')
        .upload(path, file, { upsert: true })

      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path)

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: urlData.publicUrl })
        .eq('id', user.id)

      if (updateError) throw updateError

      await refreshProfile()
      toast.success('تم تحديث الصورة الشخصية ✅')
    } catch (err) {
      console.error(err)
      toast.error('تعذر رفع الصورة — تأكد من إعداد التخزين في Supabase')
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !fullName.trim()) {
      toast.error('الاسم مطلوب')
      return
    }
    const cleanPhone = toLatinNumerals(phone).replace(/\s+/g, '')
    if (cleanPhone && cleanPhone.length < 9) {
      toast.error('رقم الجوال يجب أن يكون 9 أرقام فأكثر')
      return
    }

    setIsSaving(true)
    try {
      const { error } = await supabase.rpc('update_my_profile_info', {
        p_full_name: fullName.trim(),
        p_phone: cleanPhone || null,
      })

      if (error) throw error
      await refreshProfile()
      toast.success('تم حفظ التغييرات ✅')
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء الحفظ'
      toast.error(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast.error('كلمة المرور يجب أن تكون 6 أحرف/أرقام على الأقل')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('كلمتا المرور غير متطابقتين')
      return
    }

    setIsChangingPassword(true)
    try {
      const { error: authErr } = await supabase.auth.updateUser({ password: newPassword })
      if (authErr) throw authErr

      await supabase.rpc('complete_password_change')
      await refreshProfile()

      setNewPassword('')
      setConfirmPassword('')
      toast.success('تم تغيير كلمة المرور بنجاح ✅')
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'تعذر تغيير كلمة المرور'
      toast.error(message)
    } finally {
      setIsChangingPassword(false)
    }
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'مستخدم'

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800">الملف الشخصي</h2>
      </div>

      {/* بطاقة الصورة والاسم والدور */}
      <div className="bg-gradient-to-br from-primary-700 to-primary-900 rounded-3xl p-6 text-white text-center">
        <div className="relative inline-block mb-3">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={displayName}
              className="w-24 h-24 rounded-full object-cover border-4 border-white/30 shadow-lg"
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-gold-400/20 border-4 border-white/25 flex items-center justify-center text-2xl font-bold text-gold-300">
              {getInitials(displayName) || <User className="w-10 h-10" />}
            </div>
          )}

          <label className="absolute bottom-0 left-0 w-8 h-8 bg-gold-500 hover:bg-gold-400 text-primary-900 rounded-full flex items-center justify-center shadow cursor-pointer transition-colors">
            {isUploadingAvatar ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              disabled={isUploadingAvatar}
              className="hidden"
            />
          </label>
        </div>

        <h3 className="text-xl font-bold">{displayName}</h3>
        <div className="inline-flex items-center gap-1.5 mt-1.5 bg-white/15 px-3 py-1 rounded-full text-xs text-primary-100">
          <Shield className="w-3.5 h-3.5 text-gold-300" />
          <span>{role ? SYSTEM_ROLE_LABELS[role] : 'غير محدد'}</span>
        </div>
      </div>

      {/* تعديل البيانات الأساسية */}
      <form onSubmit={handleSave} className="card space-y-4">
        <h4 className="font-bold text-gray-700 text-sm">البيانات الأساسية</h4>

        <div>
          <label className="label">الاسم الكامل</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="input"
            placeholder="أدخل اسمك الكامل"
          />
        </div>

        <div>
          <label className="label">رقم الجوال</label>
          <div className="relative">
            <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input pr-9 num-ltr text-left"
              dir="ltr"
              placeholder="7xxxxxxxx"
            />
          </div>
        </div>

        <button type="submit" disabled={isSaving} className="btn-primary w-full">
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري الحفظ...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>حفظ التغييرات</span>
            </>
          )}
        </button>
      </form>

      {/* تغيير الرقم السري */}
      <form onSubmit={handleChangePassword} className="card space-y-4">
        <h4 className="font-bold text-gray-700 text-sm flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-primary-600" />
          <span>تغيير الرقم السري</span>
        </h4>

        <div>
          <label className="label">الرقم السري الجديد</label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input pl-10"
              placeholder="6 أحرف/أرقام على الأقل"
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
          <label className="label">تأكيد الرقم السري الجديد</label>
          <input
            type={showPass ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="input"
            placeholder="أعد كتابة الرقم السري الجديد"
          />
        </div>

        <button type="submit" disabled={isChangingPassword} className="btn-secondary w-full">
          {isChangingPassword ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري التحديث...</span>
            </>
          ) : (
            <>
              <KeyRound className="w-4 h-4" />
              <span>تحديث الرقم السري</span>
            </>
          )}
        </button>
      </form>

      {/* المبادرات المرتبط بها */}
      {myInitiatives.length > 0 && (
        <div className="card space-y-3">
          <h4 className="font-bold text-gray-700 text-sm">المبادرات المشارك فيها</h4>
          <div className="space-y-2">
            {myInitiatives.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between bg-gray-50 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-primary-600" />
                  <span className="text-sm font-medium text-gray-800">
                    {item.initiatives?.name_ar ?? 'مبادرة'}
                  </span>
                </div>
                <span className="badge badge-green">
                  {INITIATIVE_ROLE_LABELS[item.role] ?? item.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* تسجيل الخروج */}
      <button
        onClick={handleSignOut}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-red-50 text-red-600 hover:bg-red-100 font-medium text-sm transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span>تسجيل الخروج</span>
      </button>
    </div>
  )
}
