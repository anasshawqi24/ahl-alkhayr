import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase, createIsolatedAuthClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import {
  UserPlus, Loader2, Sprout, Shield, Users, Trash2,
  Edit2, KeyRound, Search, X, Check, Headphones
} from 'lucide-react'
import { cn, toLatinNumerals } from '@/lib/utils'
import {
  SYSTEM_ROLE_LABELS,
  INITIATIVE_ROLE_LABELS,
  GENERAL_MANAGEMENT_ROLES,
  type Profile,
  type UserRole,
  type Initiative,
  type InitiativeRole,
} from '@/types'
import toast from 'react-hot-toast'

const INITIATIVE_ROLE_MAP: Partial<Record<UserRole, InitiativeRole>> = {
  initiative_director: 'director',
  initiative_deputy: 'deputy',
  general_supervisor: 'general_supervisor',
  supervisor: 'supervisor',
}

interface UserMembershipRow {
  id: string
  initiative_id: string
  user_id: string
  role: InitiativeRole
  is_active: boolean
  initiatives: { id: string; name: string; name_ar: string } | null
}

export default function AdminPage() {
  const { user, role } = useAuth()
  const isSuperAdmin = role === 'super_admin'
  const isTechSupport = role === 'tech_support'
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<'users' | 'initiatives'>('users')
  const [searchTerm, setSearchTerm] = useState('')
  const [filterScope, setFilterScope] = useState<string>('all')

  // حالة إضافة مستخدم (بدون كلمة مرور - الافتراضي رقم الجوال)
  const [showAddUser, setShowAddUser] = useState(false)
  const [newUser, setNewUser] = useState({
    full_name: '',
    phone: '',
    role: 'supervisor' as UserRole,
    initiative_id: '',
  })
  const [isCreating, setIsCreating] = useState(false)

  // حالة تعديل بيانات مستخدم
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    role: 'supervisor' as UserRole,
    is_active: true,
  })

  // حالة إعادة تعيين كلمة المرور
  const [resetTargetUser, setResetTargetUser] = useState<Profile | null>(null)
  const [customResetPassword, setCustomResetPassword] = useState('')

  // حالة تعيين عضو لمبادرة (للمدير العام فقط)
  const [selectedInitForMembers, setSelectedInitForMembers] = useState<string>('')
  const [memberUserId, setMemberUserId] = useState('')
  const [memberRole, setMemberRole] = useState<InitiativeRole>('supervisor')

  // حالات تأكيد الحذف داخل الواجهة (بدلاً من window.confirm)
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null)
  const [confirmDeleteInitId, setConfirmDeleteInitId] = useState<string | null>(null)
  const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState<string | null>(null)

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false })
      return (data ?? []) as Profile[]
    },
  })

  const { data: initiatives = [] } = useQuery({
    queryKey: ['initiatives'],
    queryFn: async () => {
      const { data } = await supabase.from('initiatives').select('*').order('created_at')
      return (data ?? []) as Initiative[]
    },
  })

  const { data: allMemberships = [] } = useQuery({
    queryKey: ['all-initiative-memberships'],
    queryFn: async () => {
      const { data } = await supabase
        .from('initiative_members')
        .select('id, initiative_id, user_id, role, is_active, initiatives(id, name, name_ar)')
        .eq('is_active', true)
      return (data ?? []) as unknown as UserMembershipRow[]
    },
  })

  const { data: members = [] } = useQuery({
    queryKey: ['initiative-members', selectedInitForMembers],
    queryFn: async () => {
      if (!selectedInitForMembers) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('id, user_id, role, is_active, profiles!initiative_members_user_id_fkey(full_name, phone)')
        .eq('initiative_id', selectedInitForMembers)
      return (data ?? []) as unknown as {
        id: string
        user_id: string
        role: InitiativeRole
        is_active: boolean
        profiles: { full_name: string; phone: string | null } | null
      }[]
    },
    enabled: !!selectedInitForMembers && isSuperAdmin,
  })

  // تجميع عضويات المبادرات لكل مستخدم
  const membershipsByUser = new Map<string, UserMembershipRow[]>()
  for (const m of allMemberships) {
    const arr = membershipsByUser.get(m.user_id) ?? []
    arr.push(m)
    membershipsByUser.set(m.user_id, arr)
  }

  // إنشاء مستخدم جديد: كلمة المرور الافتراضية = رقم الجوال
  const createUser = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanPhone = toLatinNumerals(newUser.phone).replace(/\s+/g, '')
    if (!newUser.full_name.trim() || cleanPhone.length < 9) {
      toast.error('تأكد من الاسم ورقم الجوال (9 أرقام فأكثر)')
      return
    }
    if (INITIATIVE_ROLE_MAP[newUser.role] && !(newUser.initiative_id || initiatives[0]?.id)) {
      toast.error('يرجى تحديد المبادرة التابع لها المستخدم')
      return
    }

    setIsCreating(true)
    try {
      const email = `${cleanPhone}@ahl-alkhayr.app`
      const isolatedClient = createIsolatedAuthClient()

      const { data: authData, error: authError } = await isolatedClient.auth.signUp({
        email,
        password: cleanPhone,
        options: {
          data: {
            full_name: newUser.full_name.trim(),
            phone: cleanPhone,
            role: newUser.role,
            must_change_password: true,
          },
        },
      })

      if (authError) throw authError
      if (!authData.user || (authData.user.identities && authData.user.identities.length === 0)) {
        toast.error('رقم الجوال مسجل مسبقًا في النظام')
        return
      }

      const { error: rpcError } = await supabase.rpc('admin_finalize_user', {
        p_user_id: authData.user.id,
        p_full_name: newUser.full_name.trim(),
        p_phone: cleanPhone,
        p_role: newUser.role,
      })

      if (rpcError) throw rpcError

      const initRole = INITIATIVE_ROLE_MAP[newUser.role]
      const targetInitId = newUser.initiative_id || initiatives[0]?.id
      if (initRole && targetInitId) {
        await supabase.from('initiative_members').upsert(
          {
            initiative_id: targetInitId,
            user_id: authData.user.id,
            role: initRole,
            is_active: true,
          },
          { onConflict: 'initiative_id,user_id' }
        )
      }

      toast.success(`تم إنشاء حساب ${newUser.full_name} (كلمة المرور المبدئية: ${cleanPhone}) ✅`)
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      queryClient.invalidateQueries({ queryKey: ['initiative-members'] })
      setShowAddUser(false)
      setNewUser({ full_name: '', phone: '', role: 'supervisor', initiative_id: '' })
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء إنشاء المستخدم'
      toast.error(message)
    } finally {
      setIsCreating(false)
    }
  }

  const updateUserMutation = useMutation({
    mutationFn: async () => {
      if (!editingUserId) return
      const cleanPhone = toLatinNumerals(editForm.phone).replace(/\s+/g, '')
      if (!editForm.full_name.trim()) throw new Error('الاسم مطلوب')
      if (cleanPhone && cleanPhone.length < 9) throw new Error('رقم الجوال يجب أن يكون 9 أرقام فأكثر')

      const { error } = await supabase.rpc('admin_update_user', {
        p_user_id: editingUserId,
        p_full_name: editForm.full_name.trim(),
        p_phone: cleanPhone || null,
        p_role: editForm.role,
        p_is_active: editForm.is_active,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم تحديث بيانات المستخدم ✅')
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      setEditingUserId(null)
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر تحديث البيانات'),
  })

  const resetPasswordMutation = useMutation({
    mutationFn: async () => {
      if (!resetTargetUser) return
      const trimmedPass = customResetPassword.trim()
      if (trimmedPass && trimmedPass.length < 6) {
        throw new Error('كلمة المرور يجب أن تكون 6 أحرف/أرقام على الأقل')
      }
      const { error } = await supabase.rpc('admin_reset_user_password', {
        p_user_id: resetTargetUser.id,
        p_new_password: trimmedPass || null,
      })
      if (error) throw error
    },
    onSuccess: () => {
      const usedPass = customResetPassword.trim() || resetTargetUser?.phone || ''
      toast.success(`تمت إعادة تعيين كلمة المرور إلى (${usedPass}) بنجاح ✅`)
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      setResetTargetUser(null)
      setCustomResetPassword('')
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر إعادة تعيين كلمة المرور'),
  })

  const toggleUserActive = useMutation({
    mutationFn: async (u: Profile) => {
      const { error } = await supabase.rpc('admin_update_user', {
        p_user_id: u.id,
        p_full_name: u.full_name,
        p_phone: u.phone,
        p_role: u.role,
        p_is_active: !u.is_active,
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success('تم تحديث حالة المستخدم')
    },
    onError: (err: Error) => toast.error(err.message || 'فشل تحديث حالة المستخدم'),
  })

  const addMemberToInitiative = useMutation({
    mutationFn: async () => {
      if (!selectedInitForMembers || !memberUserId) return
      const { error } = await supabase.from('initiative_members').upsert(
        {
          initiative_id: selectedInitForMembers,
          user_id: memberUserId,
          role: memberRole,
          is_active: true,
        },
        { onConflict: 'initiative_id,user_id' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم تعيين العضو في المبادرة ✅')
      queryClient.invalidateQueries({ queryKey: ['initiative-members', selectedInitForMembers] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      setMemberUserId('')
    },
    onError: () => toast.error('حدث خطأ أثناء التعيين'),
  })

  const removeMember = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from('initiative_members').delete().eq('id', memberId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تمت إزالة العضو')
      setConfirmRemoveMemberId(null)
      queryClient.invalidateQueries({ queryKey: ['initiative-members', selectedInitForMembers] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
    },
    onError: (err: unknown) => {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : ''
      toast.error(msg || 'تعذرت إزالة العضو')
    },
  })

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('admin_delete_user', {
        p_user_id: userId,
      })
      if (error) {
        if (error.code === 'PGRST202' || error.message?.includes('admin_delete_user')) {
          throw new Error('يرجى تشغيل ملف SQL رقم 005 في Supabase لتفعيل حذف الأعضاء')
        }
        throw error
      }
    },
    onSuccess: () => {
      toast.success('تم حذف العضو من النظام ✅')
      setConfirmDeleteUserId(null)
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      queryClient.invalidateQueries({ queryKey: ['initiative-members'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      if (editingUserId) setEditingUserId(null)
    },
    onError: (err: unknown) => {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : ''
      toast.error(msg || 'تعذر حذف العضو')
    },
  })

  const deleteInitiativeMutation = useMutation({
    mutationFn: async (initiativeId: string) => {
      const { error: rpcError } = await supabase.rpc('admin_delete_initiative', {
        p_initiative_id: initiativeId,
      })
      if (!rpcError) return

      const isMissingRpc =
        rpcError.code === 'PGRST202' ||
        rpcError.code === '42883' ||
        rpcError.message?.toLowerCase().includes('could not find the function')

      if (!isMissingRpc) {
        throw rpcError
      }

      // مسار بديل مباشر عبر RLS في حال لم يتم تشغيل ملف 005 بعد
      const { error: donErr } = await supabase.from('donations').delete().eq('initiative_id', initiativeId)
      if (donErr) throw donErr

      const { data: deletedRows, error: initErr } = await supabase
        .from('initiatives')
        .delete()
        .eq('id', initiativeId)
        .select('id')
      if (initErr) throw initErr
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error('تعذر حذف المبادرة — تحقق من الصلاحيات أو شغّل ملف التحديث 005')
      }
    },
    onSuccess: (_data, deletedId) => {
      toast.success('تم حذف المبادرة ✅')
      setConfirmDeleteInitId(null)
      if (selectedInitForMembers === deletedId) {
        setSelectedInitForMembers('')
      }
      queryClient.invalidateQueries({ queryKey: ['initiatives'] })
      queryClient.invalidateQueries({ queryKey: ['initiatives-all'] })
      queryClient.invalidateQueries({ queryKey: ['all-initiative-memberships'] })
      queryClient.invalidateQueries({ queryKey: ['initiative-members'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      queryClient.invalidateQueries({ queryKey: ['my-initiatives'] })
    },
    onError: (err: unknown) => {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : ''
      toast.error(msg || 'تعذر حذف المبادرة')
    },
  })

  const startEditUser = (u: Profile) => {
    setEditingUserId(u.id)
    setEditForm({
      full_name: u.full_name,
      phone: u.phone ?? '',
      role: u.role,
      is_active: u.is_active,
    })
  }

  // تصفية المستخدمين حسب البحث والمبادرة/الإدارة العامة
  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      !searchTerm.trim() ||
      u.full_name.includes(searchTerm.trim()) ||
      (u.phone && u.phone.includes(searchTerm.trim()))

    if (!matchesSearch) return false

    if (filterScope === 'all') return true
    if (filterScope === 'general_management') {
      return GENERAL_MANAGEMENT_ROLES.includes(u.role)
    }
    const userMemberships = membershipsByUser.get(u.id) ?? []
    return userMemberships.some((m) => m.initiative_id === filterScope)
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary-50 rounded-2xl flex items-center justify-center">
          {isTechSupport ? (
            <Headphones className="w-5 h-5 text-primary-600" />
          ) : (
            <Shield className="w-5 h-5 text-primary-600" />
          )}
        </div>
        <div>
          <h2 className="text-lg font-bold text-gray-800">
            {isTechSupport ? 'لوحة الدعم الفني' : 'لوحة الإدارة العامة'}
          </h2>
          <p className="text-xs text-gray-500">
            {isTechSupport
              ? 'إدارة حسابات جميع المستخدمين وتحديث بياناتهم وإعادة تعيين كلمات المرور'
              : 'إدارة المستخدمين والصلاحيات وفرق المبادرات'}
          </p>
        </div>
      </div>

      {/* تبديل التبويبات (للمدير العام فقط — الدعم الفني يرى الحسابات فقط) */}
      {isSuperAdmin && (
        <div className="flex bg-gray-100 rounded-2xl p-1">
          {(['users', 'initiatives'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'flex-1 py-2.5 rounded-xl text-sm font-medium transition-all',
                activeTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
              )}
            >
              {tab === 'users' ? '👥 المستخدمون والصلاحيات' : '🌱 المبادرات والفرق'}
            </button>
          ))}
        </div>
      )}

      {/* إدارة المستخدمين */}
      {(activeTab === 'users' || isTechSupport) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-gray-500">{filteredUsers.length} من أصل {users.length} مستخدم</p>
            <button onClick={() => setShowAddUser(!showAddUser)} className="btn-primary btn-sm">
              <UserPlus className="w-4 h-4" />
              <span>إضافة مستخدم</span>
            </button>
          </div>

          {/* نموذج إضافة مستخدم (بدون كلمة مرور: الافتراضية رقم الجوال) */}
          {showAddUser && (
            <form onSubmit={createUser} className="card space-y-3 border-primary-200 bg-primary-50/30">
              <h3 className="font-bold text-gray-800 text-sm">➕ إضافة مستخدم جديد</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">الاسم الكامل *</label>
                  <input
                    type="text"
                    placeholder="مثال: أحمد محمد"
                    value={newUser.full_name}
                    onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">رقم الجوال (لتسجيل الدخول) *</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="7xxxxxxxx (9 أرقام فأكثر)"
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    className="input num-ltr text-left"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">الصلاحية / المنصب *</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                    className="input"
                  >
                    <optgroup label="الإدارة العامة (خارج المبادرات)">
                      {isSuperAdmin && (
                        <option value="super_admin">{SYSTEM_ROLE_LABELS.super_admin}</option>
                      )}
                      <option value="tech_support">{SYSTEM_ROLE_LABELS.tech_support}</option>
                      <option value="finance_manager">{SYSTEM_ROLE_LABELS.finance_manager}</option>
                      <option value="operations">{SYSTEM_ROLE_LABELS.operations}</option>
                    </optgroup>
                    <optgroup label="فرق المبادرات">
                      <option value="initiative_director">{SYSTEM_ROLE_LABELS.initiative_director}</option>
                      <option value="initiative_deputy">{SYSTEM_ROLE_LABELS.initiative_deputy}</option>
                      <option value="general_supervisor">{SYSTEM_ROLE_LABELS.general_supervisor}</option>
                      <option value="supervisor">{SYSTEM_ROLE_LABELS.supervisor}</option>
                    </optgroup>
                  </select>
                </div>

                {INITIATIVE_ROLE_MAP[newUser.role] ? (
                  <div>
                    <label className="label">المبادرة التابع لها *</label>
                    <select
                      value={newUser.initiative_id || initiatives[0]?.id || ''}
                      onChange={(e) => setNewUser({ ...newUser, initiative_id: e.target.value })}
                      className="input"
                    >
                      {initiatives.map((init) => (
                        <option key={init.id} value={init.id}>{init.name_ar}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end">
                    <p className="text-xs text-primary-700 bg-primary-50 border border-primary-100 rounded-xl px-3 py-2.5 w-full">
                      يتبع <strong>الإدارة العامة</strong> مباشرةً (ولا يرى أي مبادرة إلا إذا أُضيف إليها)
                    </p>
                  </div>
                )}
              </div>

              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                كلمة المرور المبدئية لأي مستخدم جديد هي <strong>رقم جواله نفسه</strong>، وعند أول تسجيل دخول سيطلب منه النظام تغييرها بنفسه.
              </p>

              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={isCreating} className="btn-primary flex-1">
                  {isCreating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري الإنشاء...</span>
                    </>
                  ) : (
                    'إنشاء الحساب فورًا ✅'
                  )}
                </button>
                <button type="button" onClick={() => setShowAddUser(false)} className="btn-secondary flex-1">
                  إلغاء
                </button>
              </div>
            </form>
          )}

          {/* البحث والتصفية */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="بحث بالاسم أو رقم الجوال..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input pr-10"
              />
            </div>
            <select
              value={filterScope}
              onChange={(e) => setFilterScope(e.target.value)}
              className="input"
            >
              <option value="all">جميع المبادرات والإدارة العامة</option>
              <option value="general_management">الإدارة العامة</option>
              {initiatives.map((init) => (
                <option key={init.id} value={init.id}>{init.name_ar}</option>
              ))}
            </select>
          </div>

          {/* نافذة/بطاقة إعادة تعيين الرقم السري */}
          {resetTargetUser && (
            <div className="card border-amber-300 bg-amber-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-amber-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4" />
                  <span>إعادة تعيين الرقم السري لـ {resetTargetUser.full_name}</span>
                </h4>
                <button
                  onClick={() => {
                    setResetTargetUser(null)
                    setCustomResetPassword('')
                  }}
                  className="p-1 text-gray-500 hover:text-gray-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-amber-800">
                اترك الحقل فارغًا لإعادة تعيين كلمة المرور إلى رقم الجوال (
                <span className="font-bold num-ltr">{resetTargetUser.phone || 'غير مسجل'}</span>
                )، أو أدخل كلمة مرور مؤقتة. في الحالتين سيُطلب من المستخدم تغييرها عند تسجيل الدخول القادم.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customResetPassword}
                  onChange={(e) => setCustomResetPassword(e.target.value)}
                  placeholder={`افتراضي: ${resetTargetUser.phone || 'أدخل 6 أحرف فأكثر'}`}
                  className="input flex-1 num-ltr text-left"
                  dir="ltr"
                />
                <button
                  onClick={() => resetPasswordMutation.mutate()}
                  disabled={resetPasswordMutation.isPending}
                  className="btn-primary btn-sm shrink-0"
                >
                  {resetPasswordMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'تأكيد إعادة التعيين'
                  )}
                </button>
              </div>
            </div>
          )}

          {/* قائمة المستخدمين */}
          {usersLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-20 bg-gray-100" />)}
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="card text-center py-10 text-gray-400 text-sm">
              لا توجد حسابات مطابقة
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const userMemberships = membershipsByUser.get(u.id) ?? []
                const isGenMgmt = GENERAL_MANAGEMENT_ROLES.includes(u.role)
                const isEditingThis = editingUserId === u.id
                const canModifyTarget = isSuperAdmin || isTechSupport
                const canToggleActive = u.id !== user?.id && (isSuperAdmin || u.role !== 'super_admin')
                const canDeleteUser = isSuperAdmin && u.id !== user?.id

                return (
                  <div key={u.id} className={cn('card space-y-3', !u.is_active && 'opacity-60 bg-gray-50')}>
                    <div className="flex flex-wrap items-start gap-3">
                      {u.avatar_url ? (
                        <img src={u.avatar_url} alt={u.full_name} className="w-11 h-11 rounded-xl object-cover shrink-0" />
                      ) : (
                        <div className="w-11 h-11 bg-primary-50 rounded-xl flex items-center justify-center shrink-0 font-bold text-primary-700">
                          {u.full_name?.[0] || 'م'}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-sm text-gray-800">{u.full_name}</p>
                          {!u.is_active && <span className="badge badge-red text-[10px]">معطّل</span>}
                        </div>

                        <p className="text-xs text-gray-500 num-ltr" dir="ltr">
                          {u.phone || 'بدون رقم جوال'}
                        </p>

                        {/* شارات المنصب والمبادرة أو الإدارة العامة */}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {isGenMgmt && (
                            <span className="badge badge-blue text-[11px]">
                              الإدارة العامة · {SYSTEM_ROLE_LABELS[u.role]}
                            </span>
                          )}
                          {userMemberships.map((m) => (
                            <span key={m.id} className="badge badge-green text-[11px]">
                              {m.initiatives?.name_ar ?? 'مبادرة'} · {INITIATIVE_ROLE_LABELS[m.role] ?? m.role}
                            </span>
                          ))}
                          {!isGenMgmt && userMemberships.length === 0 && (
                            <span className="badge badge-yellow text-[11px]">
                              {SYSTEM_ROLE_LABELS[u.role]} · غير معيّن في مبادرة
                            </span>
                          )}
                        </div>
                      </div>

                      {canModifyTarget && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => (isEditingThis ? setEditingUserId(null) : startEditUser(u))}
                            className="btn-secondary btn-sm text-xs"
                            title="تحديث البيانات"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>تحديث</span>
                          </button>
                          <button
                            onClick={() => {
                              setResetTargetUser(u)
                              setCustomResetPassword('')
                            }}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-amber-50 text-amber-700 hover:bg-amber-100 inline-flex items-center gap-1"
                            title="إعادة تعيين الرقم السري"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>إعادة تعيين السري</span>
                          </button>
                          {canToggleActive && (
                            <button
                              onClick={() => toggleUserActive.mutate(u)}
                              className={cn(
                                'text-xs px-2.5 py-1.5 rounded-xl font-medium',
                                u.is_active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'
                              )}
                            >
                              {u.is_active ? 'تعطيل' : 'تفعيل'}
                            </button>
                          )}
                          {canDeleteUser && (
                            confirmDeleteUserId === u.id ? (
                              <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-xl px-2 py-1">
                                <button
                                  onClick={() => deleteUserMutation.mutate(u.id)}
                                  disabled={deleteUserMutation.isPending}
                                  className="px-2 py-0.5 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700"
                                >
                                  {deleteUserMutation.isPending ? 'جاري...' : 'تأكيد الحذف'}
                                </button>
                                <button
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="px-2 py-0.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-200"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-red-600 text-white hover:bg-red-700 inline-flex items-center gap-1"
                                title="حذف العضو نهائيًا"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>حذف</span>
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>

                    {/* نموذج تعديل بيانات المستخدم */}
                    {isEditingThis && (
                      <div className="border-t border-gray-100 pt-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="label text-xs">الاسم الكامل</label>
                            <input
                              type="text"
                              value={editForm.full_name}
                              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                              className="input text-xs"
                            />
                          </div>
                          <div>
                            <label className="label text-xs">رقم الجوال</label>
                            <input
                              type="tel"
                              value={editForm.phone}
                              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                              className="input text-xs num-ltr text-left"
                              dir="ltr"
                            />
                          </div>
                          <div>
                            <label className="label text-xs">الدور العام</label>
                            <select
                              value={editForm.role}
                              onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                              disabled={u.id === user?.id || (isTechSupport && u.role === 'super_admin')}
                              className="input text-xs"
                            >
                              {(Object.entries(SYSTEM_ROLE_LABELS) as [UserRole, string][])
                                .filter(([v]) => isSuperAdmin || v !== 'super_admin' || editForm.role === 'super_admin')
                                .map(([v, l]) => (
                                  <option key={v} value={v}>{l}</option>
                                ))}
                            </select>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => updateUserMutation.mutate()}
                            disabled={updateUserMutation.isPending}
                            className="btn-primary btn-sm"
                          >
                            {updateUserMutation.isPending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>حفظ التعديل</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => setEditingUserId(null)}
                            className="btn-secondary btn-sm"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* إدارة المبادرات والفرق (للمدير العام فقط - بدون زر إضافة مبادرة) */}
      {isSuperAdmin && activeTab === 'initiatives' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">{initiatives.length} مبادرة في النظام</p>
          </div>

          <div className="space-y-3">
            {initiatives.map((init) => {
              const isSelected = selectedInitForMembers === init.id
              const isComingSoon = Boolean((init.settings as Record<string, unknown>)?.coming_soon)
              return (
                <div key={init.id} className="card space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary-50 rounded-xl flex items-center justify-center shrink-0">
                      <Sprout className="w-5 h-5 text-primary-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-gray-800">{init.name_ar}</p>
                      <p className="text-xs text-gray-500 truncate">
                        {init.type === 'permanent' ? 'دائمة' : 'موسمية'}
                        {init.description ? ` · ${init.description}` : ''}
                      </p>
                    </div>
                    {isComingSoon ? (
                      <span className="badge badge-yellow shrink-0">مساحة محجوزة</span>
                    ) : (
                      <span className={cn('badge shrink-0', init.is_active ? 'badge-green' : 'badge-gray')}>
                        {init.is_active ? 'نشطة' : 'متوقفة'}
                      </span>
                    )}
                    <button
                      onClick={() => setSelectedInitForMembers(isSelected ? '' : init.id)}
                      className="btn-secondary btn-sm shrink-0"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>الفريق</span>
                    </button>
                    {confirmDeleteInitId === init.id ? (
                      <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-xl px-2 py-1 shrink-0">
                        <button
                          onClick={() => deleteInitiativeMutation.mutate(init.id)}
                          disabled={deleteInitiativeMutation.isPending}
                          className="px-2 py-1 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700"
                        >
                          {deleteInitiativeMutation.isPending ? 'جاري...' : 'تأكيد'}
                        </button>
                        <button
                          onClick={() => setConfirmDeleteInitId(null)}
                          className="px-2 py-1 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-200"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteInitId(init.id)}
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 shrink-0"
                        title="حذف المبادرة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {isSelected && (
                    <div className="border-t border-gray-100 pt-3 space-y-3">
                      <p className="text-xs font-bold text-gray-600">تعيين عضو في {init.name_ar}:</p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={memberUserId}
                          onChange={(e) => setMemberUserId(e.target.value)}
                          className="input flex-1"
                        >
                          <option value="">اختر مستخدمًا لتعيينه...</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.full_name} ({SYSTEM_ROLE_LABELS[u.role]} - {u.phone || 'بدون جوال'})
                            </option>
                          ))}
                        </select>
                        <select
                          value={memberRole}
                          onChange={(e) => setMemberRole(e.target.value as InitiativeRole)}
                          className="input sm:w-40"
                        >
                          {(Object.entries(INITIATIVE_ROLE_LABELS) as [InitiativeRole, string][]).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                        <button
                          onClick={() => addMemberToInitiative.mutate()}
                          disabled={!memberUserId || addMemberToInitiative.isPending}
                          className="btn-primary btn-sm shrink-0"
                        >
                          تعيين
                        </button>
                      </div>

                      {members.length > 0 ? (
                        <div className="space-y-1.5">
                          {members.map((m) => (
                            <div key={m.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2 text-xs">
                              <div>
                                <span className="font-bold text-gray-800">{m.profiles?.full_name ?? 'مستخدم'}</span>
                                <span className="text-gray-400 mx-1.5">·</span>
                                <span className="text-primary-700 font-medium">{INITIATIVE_ROLE_LABELS[m.role]}</span>
                              </div>
                              {confirmRemoveMemberId === m.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => removeMember.mutate(m.id)}
                                    disabled={removeMember.isPending}
                                    className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-red-600 text-white hover:bg-red-700"
                                  >
                                    تأكيد
                                  </button>
                                  <button
                                    onClick={() => setConfirmRemoveMemberId(null)}
                                    className="px-2 py-0.5 rounded-lg text-[11px] text-gray-600 hover:bg-gray-200"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmRemoveMemberId(m.id)}
                                  className="text-red-500 hover:bg-red-50 p-1 rounded-lg"
                                  title="إزالة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-400 text-center py-2">لا يوجد أعضاء معينون بعد</p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
